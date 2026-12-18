"""歌い出しの音抽出: stdin から 44.1kHz ステレオ PCM (f32le) を読み込み、最初の 1 音を JSON で stdout に出力する。

出力形式: [{"pitch": <MIDI ノート番号>, "start": <秒>, "end": <秒>}]（歌い出しを 0 秒とする。見つからなければ []）
ログおよび進捗 (`[progress]<JSON>`) はすべて stderr に出力する。

先頭から 15 秒窓（12 秒ステップ）ごとに htdemucs でボーカル分離し、torchfcpe で音高推定して歌い出しが確定したら打ち切る。
"""

import contextlib
import json
import logging
import math
import os
import sys
from pathlib import Path

os.environ.setdefault("TQDM_DISABLE", "1")

import librosa
import numpy as np
import scipy.ndimage
import torch
import torchfcpe
from audio_separator.separator import Separator

SAMPLE_RATE = 44100
MODEL = "htdemucs.yaml"
# shifts=0 で結果を決定論的にしつつ、CPU 推論時間を 15 秒窓あたり約 11 秒に抑える
DEMUCS_PARAMS = {"segment_size": "Default", "shifts": 0, "overlap": 0.25, "segments_enabled": True}

PITCH_SR = 16000
FRAME_LEN = 1024
HOP = 160
FRAME = HOP / PITCH_SR  # 秒
WIN_SEC = 15.0  # 1 窓の長さ（秒）
STEP_SEC = 12.0  # 次の窓へ進める幅（秒、3 秒オーバーラップ）
SMOOTH = 5  # メディアンフィルタ幅（フレーム数、約 50ms）。ビブラートやオクターブ飛びを平滑化する
MIN_NOTE = 0.1  # 秒
# 原曲との音量差のしきい値 (dB)。これ以上なら歌唱区間とみなす（低いほど静かなパートを拾い、高いほどイントロ混入を防ぐ）
VOCALS_DB = -12
SILENCE_DB = -35  # 原曲のピーク音量からの下限 (dB)。これ未満は無音・雑音として除外する
PHRASE_GAP = 1.5  # この秒数より長い無音で別フレーズとみなす
MIN_PHRASE_NOTES = 3  # 本歌フレーズとみなす最小音数
MIN_PHRASE_DUR = 0.5  # 本歌フレーズとみなす最小合計時間（秒）


def progress(p: dict) -> None:
    print("[progress]" + json.dumps(p), file=sys.stderr, flush=True)


def rms(y: np.ndarray) -> np.ndarray:
    return librosa.feature.rms(y=y, frame_length=FRAME_LEN, hop_length=HOP)[0]


def sung(stem: np.ndarray, mix_rms: np.ndarray, peak_mix_rms: float) -> np.ndarray:
    """ボーカルが原曲に対して十分な音量があり、無音でないフレームのマスクを返す。"""
    r = rms(stem)
    n = min(len(r), len(mix_rms))
    r, mix_rms = r[:n], mix_rms[:n]
    with np.errstate(divide="ignore"):
        ratio = 20 * np.log10(r / np.maximum(mix_rms, 1e-9))
        loud = 20 * np.log10(r / max(peak_mix_rms, 1e-9)) > SILENCE_DB
    return (ratio > VOCALS_DB) & loud


def to_notes(f0: np.ndarray, voiced: np.ndarray) -> list[dict]:
    """f0 (Hz) と歌唱マスクから、同じ音高が続く区間を音符リストに変換する。"""
    n = min(len(f0), len(voiced))
    f0, voiced = f0[:n], voiced[:n] & (f0[:n] > 0)
    midi = np.zeros(n, dtype=np.float64)
    midi[voiced] = librosa.hz_to_midi(f0[voiced])
    # 無声区間を 0 埋めせず有声の連続区間内だけ端値複製で平滑化し、立ち上がりが低く引っ張られるのを防ぐ
    pitch = np.zeros(n, dtype=np.int32)
    i = 0
    while i < n:
        if not voiced[i]:
            i += 1
            continue
        j = i
        while j < n and voiced[j]:
            j += 1
        seg = scipy.ndimage.median_filter(midi[i:j], size=SMOOTH, mode="nearest")
        pitch[i:j] = np.round(seg).astype(np.int32)
        i = j

    notes = []
    start = 0
    for i in range(1, len(pitch) + 1):
        if i < len(pitch) and pitch[i] == pitch[start]:
            continue
        if pitch[start] and (i - start) * FRAME >= MIN_NOTE:
            notes.append({"pitch": int(pitch[start]), "start": start * FRAME, "end": i * FRAME})
        start = i
    return notes


def pick_first_note(notes: list[dict], win_end: float, is_last_win: bool) -> tuple[dict | None, int, list[dict]]:
    """音符列から本歌フレーズを選び、先頭のしゃくりを吸収した最初の 1 音を返す。"""
    if not notes:
        return None, 0, []
    dur = lambda x: x["end"] - x["start"]
    phrases: list[list[dict]] = [[notes[0]]]
    for n in notes[1:]:
        if n["start"] - phrases[-1][-1]["end"] > PHRASE_GAP:
            phrases.append([n])
        else:
            phrases[-1].append(n)

    chosen = None
    for ph in phrases:
        if len(ph) >= MIN_PHRASE_NOTES and sum(dur(x) for x in ph) >= MIN_PHRASE_DUR:
            if is_last_win or ph[0]["end"] < win_end - 0.5:
                chosen = ph
                break
        elif not is_last_win and ph[-1]["end"] >= win_end - 2.0:
            return None, 0, []
    if chosen is None:
        if not is_last_win:
            return None, 0, []
        chosen = max(phrases, key=lambda p: sum(dur(x) for x in p))

    # 先頭の短いずり上げ（しゃくり）を最大 2 段・合計 +2 半音まで次の本音へ送る
    base_pitch = chosen[0]["pitch"]
    idx, scoops = 0, 0
    while scoops < 2 and idx + 1 < len(chosen):
        n0, n1 = chosen[idx], chosen[idx + 1]
        d0, d1 = dur(n0), dur(n1)
        gap, diff, total_diff = n1["start"] - n0["end"], n1["pitch"] - n0["pitch"], n1["pitch"] - base_pitch
        if diff == 1:
            longer_ok = (d1 >= d0) if gap <= 0.025 else (d1 > d0)
            gap_ok = gap <= 0.105
        elif diff == 2:
            longer_ok = d1 > d0
            gap_ok = gap <= 0.035 or (gap <= 0.105 and d1 >= 0.30)
        else:
            break
        if d0 < 0.22 and total_diff <= 2 and gap_ok and longer_ok:
            idx += 1
            scoops += 1
        else:
            break
    return chosen[idx], scoops, chosen


def fix_octave_down(note: dict, phrase: list[dict], v16: np.ndarray, win_start: float) -> tuple[int, bool]:
    """先頭音だけ 1 オクターブ下に誤判定された場合、STFT の倍音エネルギー比で +12 半音補正する。"""
    p = note["pitch"]
    others = [x["pitch"] for x in phrase if x is not note]
    if p > 72 or not others or abs((p + 12) - float(np.median(others))) >= abs(p - float(np.median(others))):
        return p, False

    seg = v16[max(0, int((note["start"] - win_start) * PITCH_SR)) : min(len(v16), int((note["end"] - win_start) * PITCH_SR))]
    if len(seg) < 512:
        return p, False
    n_fft = min(2048, len(seg))
    spec = np.abs(librosa.stft(seg, n_fft=n_fft, hop_length=min(256, n_fft // 4))).mean(axis=1)
    freqs = librosa.fft_frequencies(sr=PITCH_SR, n_fft=n_fft)
    hz = float(librosa.midi_to_hz(p))

    def band_energy(fc: float) -> float:
        mask = (freqs >= fc * 0.94) & (freqs <= fc * 1.06)
        return float(spec[mask].max()) if np.any(mask) else 0.0

    e1, e2, e3 = band_energy(hz), band_energy(2 * hz), band_energy(3 * hz)
    if e2 >= 2.5 * max(e1, 1e-6) and e3 < 0.5 * e2:
        return p + 12, True
    return p, False


def main() -> None:
    audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").reshape(-1, 2)
    total_sec = len(audio) / SAMPLE_RATE
    if total_sec < 1.0:
        json.dump([], sys.stdout)
        return

    separator = Separator(
        log_level=logging.WARNING,
        model_file_dir=str(Path(__file__).parent / "models"),  # 初回実行時にダウンロードされる
        output_single_stem="Vocals",
        demucs_params=DEMUCS_PARAMS,
    )
    # Mac 等でも本番 (Linux) と同じく CPU で推論する
    separator.torch_device = separator.torch_device_cpu
    separator.load_model(model_filename=MODEL)
    # torchfcpe の初期化・推論は標準出力へログを出すため stderr へ逃がす
    with contextlib.redirect_stdout(sys.stderr):
        fcpe_model = torchfcpe.spawn_bundled_infer_model(device="cpu")
    # 曲全体のピークで事前に正規化する（audio-separator が窓ごとに異なる倍率で音量を縮めるのを防ぐ）
    peak = max(float(np.abs(audio).max()), 1e-9)
    gain = min(1.0, separator.normalization_threshold / peak)
    audio = audio * gain

    mix = librosa.resample(audio.mean(axis=1), orig_sr=SAMPLE_RATE, target_sr=PITCH_SR).astype(np.float32)
    peak_mix_rms = float(rms(mix).max())
    n_win = max(1, math.ceil(max(total_sec - WIN_SEC, 0.0) / STEP_SEC) + 1)

    fallback: tuple[float, list[dict], np.ndarray, float] | None = None
    progress({"stage": "separate", "percent": 0})
    for w in range(n_win):
        t_start = w * STEP_SEC
        if t_start >= total_sec:
            break
        t_end = min(total_sec, t_start + WIN_SEC)
        is_last = t_end >= total_sec - 0.1
        part = audio[int(t_start * SAMPLE_RATE) : int(t_end * SAMPLE_RATE)]
        if len(part) < SAMPLE_RATE:
            break
        if float(np.abs(part).max()) < 1e-4:
            progress({"stage": "separate", "percent": (w + 1) * 100 // n_win})
            continue

        vocals = separator.separate_numpy(part, sample_rate=SAMPLE_RATE)["Vocals"]
        progress({"stage": "separate", "percent": (w + 1) * 100 // n_win})
        v16 = librosa.resample(vocals.mean(axis=1), orig_sr=SAMPLE_RATE, target_sr=PITCH_SR).astype(np.float32)
        m16 = librosa.resample(part.mean(axis=1), orig_sr=SAMPLE_RATE, target_sr=PITCH_SR).astype(np.float32)
        audio_t = torch.from_numpy(v16).float().unsqueeze(0).unsqueeze(-1)
        with contextlib.redirect_stdout(sys.stderr), torch.no_grad():
            f0 = fcpe_model.infer(audio_t, sr=PITCH_SR, decoder_mode="local_argmax", threshold=0.006, f0_min=80, f0_max=1100, interp_uv=False)
        notes = to_notes(f0.squeeze().cpu().numpy(), sung(v16, rms(m16), peak_mix_rms))
        for n in notes:
            n["start"] += t_start
            n["end"] += t_start

        note, scoops, phrase = pick_first_note(notes, t_end, is_last_win=False)
        if note is not None:
            fixed_pitch, oct_fixed = fix_octave_down(note, phrase, v16, t_start)
            print(f"first note at {note['start']:.2f}s (pitch={fixed_pitch}, scoops={scoops}, oct_fixed={oct_fixed}, windows={w + 1}/{n_win})", file=sys.stderr)
            json.dump([{"pitch": fixed_pitch, "start": 0, "end": round(note["end"] - note["start"], 3)}], sys.stdout)
            return
        if notes:
            fb_note, _, fb_phrase = pick_first_note(notes, t_end, is_last_win=True)
            if fb_note is not None:
                fb_dur = sum(x["end"] - x["start"] for x in fb_phrase)
                if fallback is None or fb_dur > fallback[0]:
                    fallback = (fb_dur, fb_phrase, v16, t_start)
        if is_last:
            break
    if fallback is not None:
        _, fb_phrase, fb_v16, fb_start = fallback
        note, scoops, phrase = pick_first_note(fb_phrase, fb_phrase[-1]["end"] + 1.0, is_last_win=True)
        if note is not None:
            fixed_pitch, oct_fixed = fix_octave_down(note, phrase, fb_v16, fb_start)
            print(f"first note (fallback) at {note['start']:.2f}s (pitch={fixed_pitch}, scoops={scoops}, oct_fixed={oct_fixed})", file=sys.stderr)
            json.dump([{"pitch": fixed_pitch, "start": 0, "end": round(note["end"] - note["start"], 3)}], sys.stdout)
            return
    json.dump([], sys.stdout)


if __name__ == "__main__":
    main()

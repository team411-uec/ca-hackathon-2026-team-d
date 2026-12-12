"""歌い出しの音抽出: stdin から 44.1kHz ステレオ PCM (f32le) を読み込み、最初の 1 音を JSON で stdout に出力する。

出力形式: [{"pitch": <MIDI ノート番号>, "start": <秒>, "end": <秒>}]（歌い出しを 0 秒とする。見つからなければ []）
ログおよび進捗 (`[progress]<JSON>`) はすべて stderr に出力する。

先頭から窓ごとに軽い KARA で声のありそうな区間を探し、該当した窓にだけ重い Kim をかけて歌い出しが確定したら打ち切る。
"""

import json
import logging
import math
import sys
from pathlib import Path

import librosa
import numpy as np
import scipy.signal
from audio_separator.separator import Separator
from audio_separator.separator.architectures import mdx_separator

# 窓ごとに出る tqdm の進捗バーを無効化（audio-separator 0.49 に依存）
mdx_separator.tqdm = lambda it: it

SAMPLE_RATE = 44100
# イントロの楽器混入を抑えるため 2 モデルを併用し、両方が声と判定した区間を歌とみなす。
# Kim は混ざりが少ないため音高抽出に使い、KARA はリードボーカルの判定補助に使う。
VOCALS_MODEL = "Kim_Vocal_2.onnx"
LEAD_MODEL = "UVR_MDXNET_KARA_2.onnx"
# 1 窓を 1 回の推論で処理するため overlap を 0 にする
MDX_PARAMS = {"hop_length": 1024, "segment_size": 256, "overlap": 0, "batch_size": 1, "enable_denoise": False}

PITCH_SR = 22050
FRAME_LEN = 2048
HOP = 256
FRAME = HOP / PITCH_SR  # 秒
# 1 回の推論に収まる窓の長さ（44.1kHz サンプル数、約 5.7 秒）。
# モデルは固定長チャンク（hop * (segment - 1) - n_fft）で推論するためこれ以上短くしても速くならず、
# 22.05kHz 変換後に HOP の倍数になるよう丸めて窓境界でのフレームずれを防ぐ。
WINDOW = (1024 * 255 - 7680 - 1) // (2 * HOP) * (2 * HOP)
SMOOTH = 5  # メディアンフィルタ幅（フレーム数、約 60ms）。ビブラートやオクターブ飛びを平滑化する
MIN_NOTE = 0.1  # 秒
# 原曲との音量差のしきい値 (dB)。これ以上なら歌唱区間とみなす（低いほど静かなパートを拾い、高いほどイントロ混入を防ぐ）
VOCALS_DB = -12
LEAD_DB = -15
SILENCE_DB = -35  # 原曲のピーク音量からの下限 (dB)。これ未満は無音・雑音として除外する
# 歌い出し判定の許容間隔（秒）。この間隔未満で前に続く Kim 側の音も歌に含める
GAP = 0.3


def progress(p: dict) -> None:
    print("[progress]" + json.dumps(p), file=sys.stderr, flush=True)


def rms(y: np.ndarray) -> np.ndarray:
    return librosa.feature.rms(y=y, frame_length=FRAME_LEN, hop_length=HOP)[0]


def sung(stem: np.ndarray, mix_rms: np.ndarray, threshold_db: float) -> np.ndarray:
    """ボーカルが原曲に対して十分な音量があり、無音でないフレームのマスクを返す。"""
    r = rms(stem)
    with np.errstate(divide="ignore"):
        ratio = 20 * np.log10(r / np.maximum(mix_rms, 1e-9))
        loud = 20 * np.log10(r / max(float(mix_rms.max()), 1e-9)) > SILENCE_DB
    return (ratio > threshold_db) & loud


def to_notes(f0: np.ndarray, voiced: np.ndarray) -> list[dict]:
    """f0 (Hz) と歌唱マスクから、同じ音高が続く区間を音符リストに変換する。"""
    midi = librosa.hz_to_midi(f0)
    # NaN を含むとメディアンフィルタが崩れるため、無声区間を 0 埋めして処理する
    voiced = voiced & ~np.isnan(midi)
    pitch = np.round(scipy.signal.medfilt(np.where(voiced, midi, 0), SMOOTH))
    pitch[~voiced] = 0

    notes = []
    start = 0
    for i in range(1, len(pitch) + 1):
        if i < len(pitch) and pitch[i] == pitch[start]:
            continue
        if pitch[start] and (i - start) * FRAME >= MIN_NOTE:
            notes.append({"pitch": int(pitch[start]), "start": start * FRAME, "end": i * FRAME})
        start = i
    return notes


def from_first_sung(notes: list[dict], confirmed: list[dict]) -> list[dict]:
    """歌い出し以降の音符を返す。`confirmed` の先頭音を起点に、`GAP` 未満の間隔で前に続く音までさかのぼる。"""
    if not confirmed:
        return []
    i = next((i for i, n in enumerate(notes) if n["end"] > confirmed[0]["start"]), None)
    if i is None:
        return []
    while i > 0 and notes[i]["start"] - notes[i - 1]["end"] < GAP:
        i -= 1
    return notes[i:]


def main() -> None:
    audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").reshape(-1, 2)
    n_win = math.ceil(len(audio) / WINDOW)
    win = WINDOW // 2  # 22.05kHz での窓の長さ
    win_sec = win / PITCH_SR

    separators = {}
    for model in (LEAD_MODEL, VOCALS_MODEL):
        separators[model] = Separator(
            log_level=logging.WARNING,
            model_file_dir=str(Path(__file__).parent / "models"),  # 初回実行時にダウンロードされる
            mdx_params=MDX_PARAMS,
        )
        # Mac では MPS/CoreML が選ばれるが、2 モデルを同時に読み込むと推論に失敗することがあり、
        # 窓ごとの短い推論では CPU のほうが速いため、本番 (Linux) と同じく CPU で推論する
        separators[model].torch_device = separators[model].torch_device_cpu
        separators[model].onnx_execution_provider = ["CPUExecutionProvider"]
        separators[model].load_model(model_filename=model)
    # 曲全体のピークで事前に正規化する（audio-separator が窓ごとに異なる倍率で音量を縮めるのを防ぐ）
    peak = max(float(np.abs(audio).max()), 1e-9)
    gain = min(1.0, separators[LEAD_MODEL].normalization_threshold / peak)

    # 22.05kHz・窓の整数倍の長さにそろえ、未処理の窓は 0（f0 は NaN）のままにする
    mix = librosa.resample(audio.mean(axis=1), orig_sr=SAMPLE_RATE, target_sr=PITCH_SR)
    mix_rms = rms(np.pad(mix, (0, max(n_win * win - len(mix), 0)))[: n_win * win])
    stems = {model: np.zeros(n_win * win, dtype=np.float32) for model in separators}
    done = {model: np.zeros(n_win, dtype=bool) for model in separators}
    f0 = np.full(len(mix_rms), np.nan)

    def separate(model: str, w: int) -> None:
        part = audio[w * WINDOW : (w + 1) * WINDOW] * gain
        instance = separators[model].model_instance
        # separate_numpy は入力（窓）のピーク基準で出力をスケーリングするため、曲全体のピーク基準にそろえる
        primary = separators[model].separate_numpy(part, sample_rate=SAMPLE_RATE)[instance.primary_stem_name]
        primary *= peak / max(float(np.abs(part).max()), 1e-9)
        # KARA はボーカルが副ステムのため、audio-separator と同じく入力から主ステム（伴奏）を引いて作る
        y = primary if instance.primary_stem_name == "Vocals" else part - instance.compensate * primary
        y = librosa.resample(y.mean(axis=1), orig_sr=SAMPLE_RATE, target_sr=PITCH_SR)[:win]
        stems[model][w * win :][: len(y)] = y
        done[model][w] = True
        if model == VOCALS_MODEL:
            pitch = librosa.pyin(
                stems[model][w * win : (w + 1) * win],
                fmin=librosa.note_to_hz("C2"),
                fmax=librosa.note_to_hz("C6"),
                sr=PITCH_SR,
                frame_length=FRAME_LEN,
                hop_length=HOP,
            )[0]
            f0[w * win // HOP : (w + 1) * win // HOP] = pitch[: win // HOP]

    k = math.ceil(MIN_NOTE / FRAME)  # MIN_NOTE のフレーム数
    progress({"stage": "separate", "percent": 0})
    for w in range(n_win):
        separate(LEAD_MODEL, w)
        progress({"stage": "separate", "percent": (w + 1) * 100 // n_win})
        lead_sung = sung(stems[LEAD_MODEL], mix_rms, LEAD_DB)
        # 前の窓との境界をまたぐ分も含め、KARA が MIN_NOTE 以上連続して声と判定した区間がなければスキップ
        lead = lead_sung[max(w * win // HOP - k + 1, 0) : (w + 1) * win // HOP]
        if not (np.convolve(lead, np.ones(k), "valid") == k).any():
            continue
        separate(VOCALS_MODEL, w)
        while True:
            vocals_sung = sung(stems[VOCALS_MODEL], mix_rms, VOCALS_DB)
            notes = from_first_sung(to_notes(f0, vocals_sung), to_notes(f0, vocals_sung & lead_sung))
            if not notes:
                break
            note = notes[0]
            # GAP 未満で前に続く音が未処理の窓にある可能性があるため、その窓も分離して判定し直す
            before = int((note["start"] - GAP) // win_sec)
            if before >= 0 and not done[VOCALS_MODEL][before]:
                separate(VOCALS_MODEL, before)
                continue
            # 窓の終端で途切れている音は長さが確定しないので、次の窓も分離する
            after = int((note["end"] + MIN_NOTE) // win_sec)
            if after < n_win and not done[VOCALS_MODEL][after]:
                separate(VOCALS_MODEL, after)
                continue
            windows = {model: int(d.sum()) for model, d in done.items()}
            print(f"first note at {note['start']:.2f}s (separated windows: {windows} / {n_win})", file=sys.stderr)
            json.dump([{"pitch": note["pitch"], "start": 0, "end": round(note["end"] - note["start"], 3)}], sys.stdout)
            return
    json.dump([], sys.stdout)


if __name__ == "__main__":
    main()

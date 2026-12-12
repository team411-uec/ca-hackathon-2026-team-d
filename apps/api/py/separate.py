"""歌メロ抽出: stdin から 44.1kHz ステレオ PCM (f32le) を読み込み、音符の JSON を stdout に出力する。

出力形式: [{"pitch": <MIDI ノート番号>, "start": <秒>, "end": <秒>}]（歌い出しを 0 秒とする）
ログおよび進捗 (`[progress]<JSON>`) はすべて stderr に出力する。
"""

import json
import logging
import sys
from pathlib import Path

import librosa
import numpy as np
import scipy.signal
from audio_separator.separator import Separator
from audio_separator.separator.architectures import mdx_separator

SAMPLE_RATE = 44100
# イントロの楽器混入を抑えるため 2 モデルを併用し、両方が声と判定した区間を歌とみなす。
# Kim は混ざりが少ないため音高抽出に使い、より高速な KARA はリードボーカルの判定補助に使う。
VOCALS_MODEL = "Kim_Vocal_2.onnx"
LEAD_MODEL = "UVR_MDXNET_KARA_2.onnx"
# 各モデルの処理時間比に合わせた進捗範囲 (開始%, 終了%)
SPANS = {LEAD_MODEL: (0, 20), VOCALS_MODEL: (20, 100)}

PITCH_SR = 22050
FRAME_LEN = 2048
HOP = 256
FRAME = HOP / PITCH_SR  # 秒
SMOOTH = 5  # メディアンフィルタ幅（フレーム数、約 60ms）。ビブラートやオクターブ飛びを平滑化する
MIN_NOTE = 0.1  # 秒
# 原曲との音量差のしきい値 (dB)。これ以上なら歌唱区間とみなす（低いほど静かなパートを拾い、高いほどイントロ混入を防ぐ）
VOCALS_DB = -12
LEAD_DB = -15
SILENCE_DB = -35  # ピーク音量からの下限 (dB)。これ未満は無音・雑音として除外する
# 歌い出し判定の許容間隔（秒）。この間隔未満で前に続く Kim 側の音も歌に含める
GAP = 0.3


def progress(p: dict) -> None:
    print("[progress]" + json.dumps(p), file=sys.stderr, flush=True)


class SeparationProgress:
    """mdx_separator の tqdm を置き換えて進捗を通知する。
    モデルごとにボーカル抽出と副ステム生成の 2 回ループが回るが、
    進捗率が増えたときだけ出力するため、実質 1 回目のパスで範囲が進む。"""

    def __init__(self) -> None:
        self.span = (0, 0)
        self.last = -1

    def __call__(self, iterable):
        items = list(iterable)
        lo, hi = self.span
        for i, item in enumerate(items):
            yield item
            percent = lo + (i + 1) * (hi - lo) // len(items)
            if percent > self.last:
                self.last = percent
                progress({"stage": "separate", "percent": percent})


separation_progress = SeparationProgress()
# audio-separator 0.49 の `from tqdm import tqdm` に依存。仕様変更時は進捗が出なくなるだけで処理自体は動く。
mdx_separator.tqdm = separation_progress


def rms(y: np.ndarray) -> np.ndarray:
    return librosa.feature.rms(y=y, frame_length=FRAME_LEN, hop_length=HOP)[0]


def sung(stem: np.ndarray, mix_rms: np.ndarray, threshold_db: float) -> np.ndarray:
    """ボーカルが原曲に対して十分な音量があり、無音でないフレームのマスクを返す。"""
    r = rms(stem)
    peak = max(float(r.max()), 1e-9)
    with np.errstate(divide="ignore"):
        ratio = 20 * np.log10(r / np.maximum(mix_rms, 1e-9))
        loud = 20 * np.log10(r / peak) > SILENCE_DB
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

    separator = Separator(
        log_level=logging.WARNING,
        model_file_dir=str(Path(__file__).parent / "models"),  # 初回実行時にダウンロードされる
    )
    progress({"stage": "separate", "percent": 0})
    stems = {}
    for model in (LEAD_MODEL, VOCALS_MODEL):
        separation_progress.span = SPANS[model]
        separator.load_model(model_filename=model)
        vocals = separator.separate_numpy(audio, sample_rate=SAMPLE_RATE)["Vocals"].mean(axis=1)
        stems[model] = librosa.resample(vocals, orig_sr=SAMPLE_RATE, target_sr=PITCH_SR)

    progress({"stage": "pitch"})
    y = stems[VOCALS_MODEL]
    f0, _, _ = librosa.pyin(
        y,
        fmin=librosa.note_to_hz("C2"),
        fmax=librosa.note_to_hz("C6"),
        sr=PITCH_SR,
        frame_length=FRAME_LEN,
        hop_length=HOP,
    )
    mix_rms = rms(librosa.resample(audio.mean(axis=1), orig_sr=SAMPLE_RATE, target_sr=PITCH_SR))
    vocals_sung = sung(y, mix_rms, VOCALS_DB)
    both_sung = vocals_sung & sung(stems[LEAD_MODEL], mix_rms, LEAD_DB)
    notes = from_first_sung(to_notes(f0, vocals_sung), to_notes(f0, both_sung))

    if notes:
        offset = notes[0]["start"]
        print(f"first note at {offset:.2f}s", file=sys.stderr)
        for n in notes:
            n["start"] = round(n["start"] - offset, 3)
            n["end"] = round(n["end"] - offset, 3)
    json.dump(notes, sys.stdout)


if __name__ == "__main__":
    main()

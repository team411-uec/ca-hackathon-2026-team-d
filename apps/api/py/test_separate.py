"""実行: uv run python test_separate.py"""

import librosa
import numpy as np

from separate import PITCH_SR, fix_octave_down, pick_first_note, to_notes


def n(pitch, start, end):
    return {"pitch": pitch, "start": start, "end": end}


# to_notes: 無音は空、音高変化する有声区間の先頭も端値複製で 0 側に引っ張られないこと
assert to_notes(np.zeros(40), np.zeros(40, dtype=bool)) == []
f0, voiced = np.zeros(50, dtype=np.float64), np.zeros(50, dtype=bool)
f0[10:25], f0[25:40] = librosa.midi_to_hz(62), librosa.midi_to_hz(64)
voiced[10:40] = True
notes = to_notes(f0, voiced)
assert [(x["pitch"], round(x["start"], 2), round(x["end"], 2)) for x in notes] == [(62, 0.1, 0.25), (64, 0.25, 0.4)], notes

# pick_first_note: 空入力は None、イントロの単発ノイズを飛ばして本歌フレーズを拾う
assert pick_first_note([], 15.0, False)[0] is None
intro = [n(55, 1.0, 1.15), n(57, 1.2, 1.35)]
verse = [n(62, 5.0, 5.25), n(64, 5.25, 5.5), n(67, 5.5, 5.8)]
assert pick_first_note(intro + verse, 15.0, False)[:2] == (verse[0], 0)

# pick_first_note: 1 段・2 段のしゃくりを次の本音へ送る（本音の +2 半音跳躍は誤吸収しない）
scoop1 = [n(61, 2.0, 2.12), n(62, 2.12, 2.5), n(64, 2.5, 2.8)]
scoop2 = [n(60, 2.0, 2.1), n(61, 2.1, 2.22), n(62, 2.22, 2.6)]
real_step = [n(60, 2.0, 2.15), n(62, 2.22, 2.4), n(64, 2.4, 2.8)]
assert (pick_first_note(scoop1, 15.0, False)[0]["pitch"], pick_first_note(scoop1, 15.0, False)[1]) == (62, 1)
assert (pick_first_note(scoop2, 15.0, False)[0]["pitch"], pick_first_note(scoop2, 15.0, False)[1]) == (62, 2)
assert (pick_first_note(real_step, 15.0, False)[0]["pitch"], pick_first_note(real_step, 15.0, False)[1]) == (60, 0)

# pick_first_note: 窓終端で途切れた短いフレーズは保留、最終窓なら最長を採用
tail = [n(62, 14.5, 14.7)]
assert pick_first_note(tail, 15.0, False)[0] is None
assert pick_first_note(tail, 15.0, True)[0] == tail[0]

# fix_octave_down: 2 倍音（C5）の波形を C4 と誤判定した音だけ +12 補正し、通常の C4（倍音あり）はそのまま残す
t = np.arange(int(PITCH_SR * 0.3)) / PITCH_SR
phrase = [n(60, 0.0, 0.3), n(72, 0.3, 0.6), n(74, 0.6, 0.9)]
c4_hz, c5_hz = librosa.midi_to_hz(60), librosa.midi_to_hz(72)
assert fix_octave_down(phrase[0], phrase, np.sin(2 * np.pi * c5_hz * t).astype(np.float32), 0.0) == (72, True)
rich_c4 = (np.sin(2 * np.pi * c4_hz * t) + 0.8 * np.sin(2 * np.pi * 2 * c4_hz * t) + 0.5 * np.sin(2 * np.pi * 3 * c4_hz * t)).astype(np.float32)
assert fix_octave_down(phrase[0], phrase, rich_c4, 0.0) == (60, False)
print("ok")

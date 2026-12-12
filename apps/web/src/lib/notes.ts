const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const SOLFEGE = ["ド", "ド♯", "レ", "レ♯", "ミ", "ファ", "ファ♯", "ソ", "ソ♯", "ラ", "ラ♯", "シ"];

/** 編集で選べる音の範囲（C1〜C7） */
export const MIN_MIDI = 24;
export const MAX_MIDI = 96;

export type Note = {
  /** MIDI ノート番号（A4 = 69） */
  midi: number;
  /** 音名。例: "A4" */
  name: string;
  /** 階名。例: "ラ" */
  solfege: string;
  /** その音のちょうどの周波数（Hz） */
  frequency: number;
};

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** MIDI ノート番号から音を作る */
export function midiToNote(midi: number): Note {
  const index = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return {
    midi,
    name: `${NOTE_NAMES[index]}${octave}`,
    solfege: SOLFEGE[index],
    frequency: midiToFrequency(midi),
  };
}

/** 周波数に最も近い平均律の音（A4 = 440Hz）を返す */
export function frequencyToNote(frequency: number): Note {
  return midiToNote(Math.round(69 + 12 * Math.log2(frequency / 440)));
}

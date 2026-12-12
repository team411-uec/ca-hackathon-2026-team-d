import { MAX_MIDI, MIN_MIDI, midiToNote, type Note } from "../../lib/notes";
import styles from "./PitchCheckPage.module.css";

type Props = {
  /** 編集前の音 */
  original: Note;
  /** 今の音 */
  value: Note;
  onChange: (note: Note) => void;
};

/** ▼▲ で音の高さを半音ずつ変える */
export function PitchEditor({ original, value, onChange }: Props) {
  const diff = value.midi - original.midi;
  const shift = (semitones: number) => {
    const midi = Math.min(MAX_MIDI, Math.max(MIN_MIDI, value.midi + semitones));
    onChange(midiToNote(midi));
  };

  return (
    <div className={styles.pitchEditor}>
      <div className={styles.pitchRow}>
        <button
          type="button"
          className={styles.stepButton}
          onClick={() => shift(-1)}
          disabled={value.midi <= MIN_MIDI}
          aria-label="半音下げる"
        >
          ▼
        </button>
        <div className={styles.pitchValue} aria-live="polite">
          <span className={styles.pitchSolfege}>{value.solfege}</span>
          <span className={styles.pitchName}>{value.name}</span>
        </div>
        <button
          type="button"
          className={styles.stepButton}
          onClick={() => shift(1)}
          disabled={value.midi >= MAX_MIDI}
          aria-label="半音上げる"
        >
          ▲
        </button>
      </div>
      {diff === 0 ? (
        <p className={styles.pitchDiff}>▼▲ で高さを変更できます</p>
      ) : (
        <p className={styles.pitchDiff}>
          元の音（{original.solfege} {original.name}）から {diff > 0 ? `+${diff}` : diff} 半音
          <button type="button" className={styles.inlineButton} onClick={() => onChange(original)}>
            元に戻す
          </button>
        </p>
      )}
    </div>
  );
}

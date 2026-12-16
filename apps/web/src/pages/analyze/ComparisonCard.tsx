import { midiToNote, type Note } from "../../lib/notes";
import styles from "./ComparisonCard.module.css";
import { describeInterval } from "./interval";

type Props = {
  /** 録音した自分の声の音 */
  sung: Note;
  /** 原曲の歌い出しの音（MIDI ノート番号） */
  originalMidi: number;
};

/** 自分の声と原曲の歌い出しの、音の高さの違いを表示するカード */
export function ComparisonCard({ sung, originalMidi }: Props) {
  const original = midiToNote(Math.round(originalMidi));
  const diff = sung.midi - original.midi;

  return (
    <section className={styles.card} aria-label="歌い出しとの比較">
      <p className={styles.label}>歌い出しとの比較</p>
      {diff === 0 ? (
        <p className={styles.headline}>ぴったり同じ高さ！</p>
      ) : (
        <>
          <p className={styles.headline}>
            原曲より <strong className={styles.interval}>{describeInterval(diff)}</strong>{" "}
            {diff > 0 ? "高い" : "低い"}
          </p>
          <p className={styles.sub}>半音 {Math.abs(diff)} つ分</p>
        </>
      )}
      <div className={styles.compare}>
        <NoteColumn label="あなた" note={sung} />
        <span className={styles.vs} aria-hidden="true">
          ⇄
        </span>
        <NoteColumn label="原曲" note={original} />
      </div>
    </section>
  );
}

function NoteColumn({ label, note }: { label: string; note: Note }) {
  return (
    <div className={styles.column}>
      <span className={styles.columnLabel}>{label}</span>
      <span className={styles.solfege}>{note.solfege}</span>
      <span className={styles.noteName}>{note.name}</span>
    </div>
  );
}

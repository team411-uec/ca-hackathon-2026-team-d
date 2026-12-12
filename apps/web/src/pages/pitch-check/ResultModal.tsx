import { useState } from "react";
import type { Note } from "../../lib/notes";
import { getNoteGroups, type NewNote, saveNotes } from "../../stores/pitchNotes";
import { Modal } from "./Modal";
import styles from "./PitchCheckPage.module.css";
import { PitchEditor } from "./PitchEditor";
import { playNote } from "./playNote";

type Props = {
  /** 認識した音。判定できなかったときは null */
  note: Note | null;
  onClose: () => void;
};

type SaveMode = "original" | "edited" | "both";

/** 録音直後の解析結果。高さを変えて、元の音・編集後の音・両方のいずれかを保存できる */
export function ResultModal({ note, onClose }: Props) {
  const [name, setName] = useState(() => `録音 ${getNoteGroups().length + 1}`);
  const [edited, setEdited] = useState<Note | null>(note);

  if (!note || !edited) {
    return (
      <Modal labelledBy="result-title" onClose={onClose}>
        <h2 id="result-title" className={styles.modalTitle}>
          解析結果
        </h2>
        <p className={styles.modalMessage}>
          音の高さを判定できませんでした。
          <br />
          もう一度、はっきり歌ってみてください。
        </p>
        <button type="button" className={styles.secondaryButton} onClick={onClose} autoFocus>
          閉じる
        </button>
      </Modal>
    );
  }

  const isEdited = edited.midi !== note.midi;

  const save = (mode: SaveMode) => {
    const baseName = name.trim() || note.solfege;
    const items: NewNote[] = [];
    if (mode !== "edited") items.push({ name: baseName, note, kind: "original" });
    if (mode !== "original") {
      items.push({
        name: mode === "both" ? `${baseName}（編集）` : baseName,
        note: edited,
        kind: "edited",
      });
    }
    saveNotes(items);
    onClose();
  };

  return (
    <Modal labelledBy="result-title" onClose={onClose}>
      <h2 id="result-title" className={styles.modalTitle}>
        解析結果
      </h2>
      <PitchEditor original={note} value={edited} onChange={setEdited} />

      <div className={styles.buttonRow}>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => playNote(note.frequency)}
        >
          ♪ 元の音
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => playNote(edited.frequency)}
          disabled={!isEdited}
        >
          ♪ 編集後
        </button>
      </div>

      <label className={styles.saveLabel}>
        保存名
        <input
          className={styles.saveInput}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={30}
        />
      </label>

      {isEdited ? (
        <>
          <button type="button" className={styles.primaryButton} onClick={() => save("both")}>
            両方保存
          </button>
          <div className={styles.buttonRow}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => save("original")}
            >
              元の音のみ
            </button>
            <button type="button" className={styles.secondaryButton} onClick={() => save("edited")}>
              編集後のみ
            </button>
          </div>
        </>
      ) : (
        <button type="button" className={styles.primaryButton} onClick={() => save("original")}>
          保存
        </button>
      )}

      <button type="button" className={styles.textButton} onClick={onClose}>
        保存せずに閉じる
      </button>
    </Modal>
  );
}

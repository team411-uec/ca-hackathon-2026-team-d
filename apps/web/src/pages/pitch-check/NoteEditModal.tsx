import { useEffect, useState } from "react";
import { removeNote, renameNote, saveNotes, usePitchNotes } from "../../stores/pitchNotes";
import { Modal } from "./Modal";
import styles from "./PitchCheckPage.module.css";
import { PitchEditor } from "./PitchEditor";
import { playNote } from "./playNote";

type Props = {
  noteId: string;
  onClose: () => void;
};

/** 保存済みの音の編集。名前の変更、高さを変えた音の追加、削除ができる */
export function NoteEditModal({ noteId, onClose }: Props) {
  const saved = usePitchNotes().find((note) => note.id === noteId);
  const [name, setName] = useState(saved?.name ?? "");
  const [edited, setEdited] = useState(saved?.note);

  // 対象の音が消えたら閉じる
  useEffect(() => {
    if (!saved) onClose();
  }, [saved, onClose]);

  if (!saved || !edited) return null;

  const trimmedName = name.trim();
  const canRename = trimmedName !== "" && trimmedName !== saved.name;
  const isEdited = edited.midi !== saved.note.midi;

  const addEditedNote = () => {
    saveNotes(
      [
        {
          name: `${trimmedName || saved.name}（${edited.solfege}）`,
          note: edited,
          kind: "edited",
          editedFrom: saved.id,
        },
      ],
      saved.groupId,
    );
    onClose();
  };

  const handleDelete = () => {
    if (window.confirm(`「${saved.name}」を削除しますか？`)) removeNote(saved.id);
  };

  return (
    <Modal labelledBy="edit-title" onClose={onClose}>
      <h2 id="edit-title" className={styles.modalTitle}>
        音を編集
      </h2>

      <div className={styles.renameRow}>
        <label className={styles.saveLabel}>
          保存名
          <input
            className={styles.saveInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={30}
          />
        </label>
        <button
          type="button"
          className={styles.smallButton}
          onClick={() => renameNote(saved.id, trimmedName)}
          disabled={!canRename}
        >
          変更
        </button>
      </div>

      <PitchEditor original={saved.note} value={edited} onChange={setEdited} />

      <div className={styles.buttonRow}>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => playNote(saved.note.frequency)}
        >
          ♪ この音
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => playNote(edited.frequency)}
          disabled={!isEdited}
        >
          ♪ 変更後
        </button>
      </div>

      <button
        type="button"
        className={styles.primaryButton}
        onClick={addEditedNote}
        disabled={!isEdited}
      >
        変更後の音をこのグループに追加
      </button>

      <div className={styles.buttonRow}>
        <button type="button" className={styles.dangerTextButton} onClick={handleDelete}>
          この音を削除
        </button>
        <button type="button" className={styles.textButton} onClick={onClose}>
          閉じる
        </button>
      </div>
    </Modal>
  );
}

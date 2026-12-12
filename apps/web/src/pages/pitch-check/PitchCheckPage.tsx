import { useCallback, useRef, useState } from "react";
import micIcon from "../../assets/icons/mic.svg";
import { frequencyToNote, type Note } from "../../lib/notes";
import { detectPitch } from "./detectPitch";
import { Modal } from "./Modal";
import styles from "./PitchCheckPage.module.css";
import { ResultModal } from "./ResultModal";
import { SavedNoteList } from "./SavedNoteList";
import { useAudioLevel } from "./useAudioLevel";
import { useRecorder } from "./useRecorder";

type Phase = { type: "idle" } | { type: "analyzing" } | { type: "result"; note: Note | null };

// 解析が一瞬で終わってもモーダルがチカッと消えないよう、最低限表示しておく時間
const MIN_ANALYZING_MS = 800;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function PitchCheckPage() {
  const { status, error, stream, start, stop } = useRecorder();
  const recordButtonRef = useRef<HTMLButtonElement>(null);
  useAudioLevel(stream, recordButtonRef);
  const [phase, setPhase] = useState<Phase>({ type: "idle" });
  const isRecording = status === "recording";

  const analyze = async (blob: Blob) => {
    try {
      const [frequency] = await Promise.all([detectPitch(blob), wait(MIN_ANALYZING_MS)]);
      setPhase({ type: "result", note: frequency === null ? null : frequencyToNote(frequency) });
    } catch {
      setPhase({ type: "result", note: null });
    }
  };

  const handleClick = async () => {
    if (!isRecording) {
      void start();
      return;
    }
    setPhase({ type: "analyzing" });
    const blob = await stop();
    if (blob) {
      await analyze(blob);
    } else {
      setPhase({ type: "idle" });
    }
  };

  const closeResult = useCallback(() => setPhase({ type: "idle" }), []);

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>
        マイクで歌い出し
        <br />
        を録音
      </h1>
      <button
        ref={recordButtonRef}
        type="button"
        className={`${styles.recordButton} ${isRecording ? styles.recording : ""}`}
        onClick={() => void handleClick()}
        disabled={status === "requesting"}
        aria-label={isRecording ? "録音を停止" : "録音を開始"}
        aria-pressed={isRecording}
      >
        <img src={micIcon} alt="" />
      </button>
      <p className={styles.status} aria-live="polite">
        {isRecording ? "押して録音を終了" : "押して録音を開始"}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <SavedNoteList />

      {phase.type === "analyzing" && (
        <Modal labelledBy="analyzing-title">
          <div className={styles.spinner} aria-hidden="true" />
          <h2 id="analyzing-title" className={styles.modalTitle}>
            解析中…
          </h2>
        </Modal>
      )}

      {phase.type === "result" && <ResultModal note={phase.note} onClose={closeResult} />}
    </div>
  );
}

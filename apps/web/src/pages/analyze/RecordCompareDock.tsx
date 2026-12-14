import { useRef, useState } from "react";
import micIcon from "../../assets/icons/mic.svg";
import { frequencyToNote, type Note } from "../../lib/notes";
import { detectPitch } from "../pitch-check/detectPitch";
import { useAudioLevel } from "../pitch-check/useAudioLevel";
import { useRecorder } from "../pitch-check/useRecorder";
import styles from "./RecordCompareDock.module.css";

type Props = {
  /** 自分の声の判定が終わったら呼ばれる */
  onRecorded: (note: Note) => void;
  /** すでに自分の声を判定済みか */
  hasRecorded: boolean;
  /** 動画の解析がまだ終わっていないか */
  videoPending: boolean;
};

// 判定が一瞬で終わっても「処理中」がチカッと消えないよう、最低限表示しておく時間
const MIN_PROCESSING_MS = 600;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 画面下部に固定するマイクエリア。歌い出しを録音して音の高さを判定する */
export function RecordCompareDock({ onRecorded, hasRecorded, videoPending }: Props) {
  const { status, error, stream, start, stop } = useRecorder();
  const buttonRef = useRef<HTMLButtonElement>(null);
  useAudioLevel(stream, buttonRef);
  const [processing, setProcessing] = useState(false);
  const [failed, setFailed] = useState(false);
  const isRecording = status === "recording";

  const handleClick = async () => {
    if (!isRecording) {
      setFailed(false);
      void start();
      return;
    }
    setProcessing(true);
    try {
      const blob = await stop();
      const [frequency] = blob
        ? await Promise.all([detectPitch(blob), wait(MIN_PROCESSING_MS)])
        : [null];
      if (frequency === null) setFailed(true);
      else onRecorded(frequencyToNote(frequency));
    } catch {
      setFailed(true);
    } finally {
      setProcessing(false);
    }
  };

  const label = isRecording
    ? "録音中"
    : processing
      ? "処理中"
      : failed
        ? "音を判定できませんでした"
        : error
          ? "マイクを使用できません"
          : hasRecorded && videoPending
            ? "待機中"
            : "";

  return (
    <div className={styles.dock}>
      <div className={styles.arc} aria-hidden="true" />
      <div className={styles.content}>
        <p className={styles.statusArea} aria-live="polite">
          {label && <span className={styles.statusLabel}>{label}</span>}
        </p>
        <button
          ref={buttonRef}
          type="button"
          className={`${styles.micButton} ${isRecording ? styles.recording : ""}`}
          onClick={() => void handleClick()}
          disabled={status === "requesting" || processing}
          aria-label={isRecording ? "録音を停止" : "歌い出しの録音を開始"}
          aria-pressed={isRecording}
        >
          <img src={micIcon} alt="" className={styles.micIcon} />
        </button>
        <p className={styles.caption}>歌い出しを吹き込んで音の高さを比較</p>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ProgressBar } from "../components/ui/ProgressBar";
import { type SearchResult } from "../lib/api";
import { type Note as SungNote } from "../lib/notes";
import styles from "./AnalyzePage.module.css";
import { ComparisonCard } from "./analyze/ComparisonCard";
import { NoteCatchScene } from "./analyze/NoteCatchScene";
import { RecordCompareDock } from "./analyze/RecordCompareDock";

type Progress =
  | { stage: "download"; percent: number }
  | { stage: "separate"; percent: number }
  | { stage: "pitch" };

const STAGE_LABELS: Record<Progress["stage"], string> = {
  download: "音声をダウンロード中…",
  separate: "ボーカルを分離中…",
  pitch: "音程を解析中…",
};

function calculateProgress(p: Progress): number {
  switch (p.stage) {
    case "download":
      return p.percent * 0.5;
    case "separate":
      return 50 + p.percent * 0.4;
    case "pitch":
      return 90;
  }
}

type Note = { pitch: number; start: number; end: number };

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const JAPANESE_NOTE_NAMES: Record<string, string> = {
  C: "ド",
  "C#": "ド#",
  D: "レ",
  "D#": "レ#",
  E: "ミ",
  F: "ファ",
  "F#": "ファ#",
  G: "ソ",
  "G#": "ソ#",
  A: "ラ",
  "A#": "ラ#",
  B: "シ",
};

function midiToNoteName(pitch: number): string {
  const octave = Math.floor(pitch / 12) - 1;
  const noteIndex = pitch % 12;
  return `${NOTE_NAMES[noteIndex]}${octave}`;
}

function midiToJapaneseNoteName(pitch: number): string {
  const english = midiToNoteName(pitch);
  const match = english.match(/^([A-G]#?)(-?\d+)$/);
  if (!match) return english;
  const [, note, octave] = match;
  return `${JAPANESE_NOTE_NAMES[note] ?? note}${octave}`;
}

function midiToFrequency(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

const DURATION = 1;
const RELEASE = 0.1;

const playTone = (freq: number) => {
  const audioContext = new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(freq, audioContext.currentTime);

  const now = audioContext.currentTime;
  gainNode.gain.setValueAtTime(0.3, now);
  gainNode.gain.setValueAtTime(0.3, now + DURATION - RELEASE);
  gainNode.gain.linearRampToValueAtTime(0, now + DURATION);

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.start();
  oscillator.stop(now + DURATION);
};

type LocationState = {
  result: SearchResult;
};

type NoteInfoProps = {
  label: string;
  pitch: number;
};

function NoteInfo({ label, pitch }: NoteInfoProps) {
  return (
    <div className={styles.resultBox}>
      <p className={styles.resultLabel}>{label}</p>
      <p className={styles.note}>{midiToNoteName(pitch)}</p>
      <p className={styles.japaneseNote}>{midiToJapaneseNoteName(pitch)}</p>
      <p className={styles.frequency}>{midiToFrequency(pitch).toFixed(2)} Hz</p>
      <button
        type="button"
        className={styles.playButton}
        onClick={() => playTone(midiToFrequency(pitch))}
      >
        音を鳴らす
      </button>
    </div>
  );
}

export function AnalyzePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const result = (location.state as LocationState | undefined)?.result;

  const [isAnalyzing, setIsAnalyzing] = useState(true);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<Progress["stage"]>("download");
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 下部のマイクで録音した、自分の歌い出しの音 */
  const [sungNote, setSungNote] = useState<SungNote | null>(null);

  useEffect(() => {
    if (!result?.id) {
      navigate("/pitch", { replace: true });
      return;
    }

    const es = new EventSource(
      `${import.meta.env.VITE_API_URL ?? ""}/api/midi?id=${encodeURIComponent(result.id)}`,
    );

    const handleProgress = (e: MessageEvent) => {
      const data: Progress = JSON.parse(e.data);
      setStage(data.stage);
      setProgress(calculateProgress(data));
    };

    const handleDone = (e: MessageEvent) => {
      const data: Note[] = JSON.parse(e.data);
      setNotes(data);
      setProgress(100);
      setIsAnalyzing(false);
      es.close();
    };

    const handleError = () => {
      setError("解析中にエラーが発生しました");
      setIsAnalyzing(false);
      es.close();
    };

    es.addEventListener("progress", handleProgress);
    es.addEventListener("done", handleDone);
    es.addEventListener("error", handleError);

    return () => {
      es.close();
    };
  }, [result, navigate]);

  const firstNote = notes?.[0];

  if (!result) return null;

  return (
    <div className={styles.page}>
      {/* 上部：動画の情報と進み具合（スクロールしない） */}
      <div className={styles.top}>
        <img src={result.thumbnail} alt="" className={styles.thumbnail} />
        <h1 className={styles.title}>{result.title}</h1>

        {isAnalyzing && <ProgressBar progress={progress} label={STAGE_LABELS[stage]} />}

        {error && <p className={styles.error}>{error}</p>}
      </div>

      {/* 結果の一覧：ここだけスクロールし、下部のマイクエリアの裏側を通る */}
      <div className={`${styles.results} ${isAnalyzing ? "" : styles.withDock}`}>
        {firstNote && !isAnalyzing && (
          <>
            {sungNote && <ComparisonCard sung={sungNote} originalMidi={firstNote.pitch} />}
            <NoteInfo label="最初の音" pitch={firstNote.pitch} />
            <NoteInfo label="三度下（短三度）" pitch={firstNote.pitch - 3} />
            <NoteInfo label="三度下（長三度）" pitch={firstNote.pitch - 4} />
          </>
        )}

        <Link to="/pitch" className={styles.back}>
          戻る
        </Link>

        {/* 動画の処理を待つ間、音符が降ってきてマイクがキャッチするアニメーション */}
        {isAnalyzing && <NoteCatchScene />}
      </div>

      {/*
        マイクエリアは解析が終わってから出す。
        解析中に出すと、小さい画面（iPhone 13 など）では待ち時間のアニメーションが
        マイクエリアの分だけ押し出され、スクロールしないと見えなくなるため。
      */}
      {!isAnalyzing && (
        <RecordCompareDock
          onRecorded={setSungNote}
          hasRecorded={sungNote !== null}
          videoPending={isAnalyzing}
        />
      )}
    </div>
  );
}

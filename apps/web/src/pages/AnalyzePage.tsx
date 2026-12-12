import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { type SearchResult } from "../lib/api";
import styles from "./AnalyzePage.module.css";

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

export function AnalyzePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const result = (location.state as LocationState | undefined)?.result;

  const [isAnalyzing, setIsAnalyzing] = useState(true);
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!result?.id) {
      navigate("/pitch", { replace: true });
      return;
    }

    const es = new EventSource(`/api/midi?id=${encodeURIComponent(result.id)}`);

    const handleDone = (e: MessageEvent) => {
      const data: Note[] = JSON.parse(e.data);
      setNotes(data);
      setIsAnalyzing(false);
      es.close();
    };

    const handleError = () => {
      setError("解析中にエラーが発生しました");
      setIsAnalyzing(false);
      es.close();
    };

    es.addEventListener("done", handleDone);
    es.addEventListener("error", handleError);

    return () => {
      es.close();
    };
  }, [result, navigate]);

  const firstNote = notes?.[0];
  const noteName = firstNote ? midiToNoteName(firstNote.pitch) : null;
  const japaneseNoteName = firstNote ? midiToJapaneseNoteName(firstNote.pitch) : null;
  const frequency = firstNote ? midiToFrequency(firstNote.pitch) : null;

  if (!result) return null;

  return (
    <div className={styles.page}>
      <img src={result.thumbnail} alt="" className={styles.thumbnail} />
      <h1 className={styles.title}>{result.title}</h1>

      {isAnalyzing && <p className={styles.analyzing}>解析中…</p>}

      {error && <p className={styles.error}>{error}</p>}

      {firstNote && !isAnalyzing && (
        <div className={styles.resultBox}>
          <p className={styles.resultLabel}>最初の音</p>
          <p className={styles.note}>{noteName}</p>
          <p className={styles.japaneseNote}>{japaneseNoteName}</p>
          <p className={styles.frequency}>{frequency?.toFixed(2)} Hz</p>
          <button
            type="button"
            className={styles.playButton}
            onClick={() => frequency && playTone(frequency)}
          >
            音を鳴らす
          </button>
        </div>
      )}

      <Link to="/pitch" className={styles.back}>
        戻る
      </Link>
    </div>
  );
}

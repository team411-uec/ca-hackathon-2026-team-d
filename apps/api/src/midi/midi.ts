import { CHANNELS, fetchPcm, SAMPLE_RATE } from "./youtube.js";
import { type Note, transcribeVocals } from "./vocals.js";

export type { Note };

// 先頭 60 秒のみ処理（前奏が 1 分を超える曲は対象外）
const MAX_SECONDS = 60;

export type Progress =
  | { stage: "download"; percent: number }
  | { stage: "separate"; percent: number }
  | { stage: "pitch" };

export const getMidi = async (
  id: string,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<Note[]> => {
  const pcm = await fetchPcm(id, (percent) => onProgress({ stage: "download", percent }), signal);
  return transcribeVocals(
    pcm.subarray(0, MAX_SECONDS * SAMPLE_RATE * CHANNELS),
    onProgress,
    signal,
  );
};

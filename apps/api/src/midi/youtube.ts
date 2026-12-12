import { spawn } from "node:child_process";
import { buffer } from "node:stream/consumers";
import { PROGRESS, readProgress, waitForExit } from "./process.js";

// 44.1kHz ステレオ PCM（separate.py の入力形式）
export const SAMPLE_RATE = 44100;
export const CHANNELS = 2;

const TIMEOUT = 120_000;
const MAX_ATTEMPTS = 3;

/** 年齢制限付き動画か（yt-dlp はログインなしで取得できない）。 */
export async function isAgeRestricted(id: string, key: string): Promise<boolean> {
  const params = new URLSearchParams({ part: "contentDetails", id, key });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
  if (res.ok === false) throw new Error(`YouTube API error: ${res.status} ${await res.text()}`);
  const data: { items: { contentDetails: { contentRating?: { ytRating?: string } } }[] } =
    await res.json();
  return data.items[0]?.contentDetails.contentRating?.ytRating === "ytAgeRestricted";
}

/** YouTube 音声を Float32 ステレオ PCM として取得する（403 対策で最大 3 回リトライ）。 */
export async function fetchPcm(
  id: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<Float32Array> {
  if (!/^[\w-]{11}$/.test(id)) throw new Error("invalid id");
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await fetchPcmOnce(id, onProgress, signal);
    } catch (e) {
      if (attempt === MAX_ATTEMPTS || signal?.aborted) throw e;
      console.error(`fetchPcm ${id}: attempt ${attempt} failed, retrying`);
    }
  }
  throw new Error("unreachable");
}

async function fetchPcmOnce(
  id: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<Float32Array> {
  const ytdlp = spawn(
    "yt-dlp",
    [
      "-f",
      "bestaudio[ext=webm]/ba/b",
      "-o",
      "-",
      "--quiet",
      "--no-warnings",
      "--progress",
      "--newline",
      "--progress-template",
      `download:${PROGRESS}%(progress._percent)s`,
      "--",
      id,
    ],
    { stdio: ["ignore", "pipe", "pipe"], timeout: TIMEOUT, signal },
  );
  const ffmpeg = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-f",
      "webm",
      "-i",
      "pipe:0",
      "-f",
      "f32le",
      "-ac",
      String(CHANNELS),
      "-ar",
      String(SAMPLE_RATE),
      "pipe:1",
    ],
    { stdio: ["pipe", "pipe", "inherit"], timeout: TIMEOUT, signal },
  );
  ffmpeg.stdin!.on("error", () => {}); // ffmpeg が先に終了した際の EPIPE を無視（失敗は終了コードで検知）
  ytdlp.stdout!.pipe(ffmpeg.stdin!);

  let last = -1;
  readProgress(ytdlp.stderr!, (payload) => {
    const percent = Math.floor(Number(payload));
    if (percent > last) {
      last = percent;
      onProgress?.(percent);
    }
  });

  const [buf] = await Promise.all([
    buffer(ffmpeg.stdout!),
    waitForExit(ytdlp, "yt-dlp"),
    waitForExit(ffmpeg, "ffmpeg"),
  ]);
  // slice() で 4 バイト境界にそろった新しい ArrayBuffer にコピーする
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

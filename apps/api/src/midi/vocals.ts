import { spawn } from "node:child_process";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import type { Progress } from "./midi.js";
import { readProgress, waitForExit } from "./process.js";

const TIMEOUT = 600_000;
// src/midi からも dist/midi からも apps/api/py を指す
const PY_DIR = fileURLToPath(new URL("../../py", import.meta.url));

/** pitch は MIDI ノート番号、start・end は歌い出しからの秒数 */
export type Note = { pitch: number; start: number; end: number };

/** ステレオ PCM（44.1kHz f32le）からボーカルの歌い出しの 1 音を採譜する（見つからなければ空配列） */
export async function transcribeVocals(
  pcm: Float32Array,
  onProgress?: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<Note[]> {
  const py = spawn("uv", ["run", "--project", PY_DIR, "python", join(PY_DIR, "separate.py")], {
    stdio: ["pipe", "pipe", "pipe"],
    timeout: TIMEOUT,
    signal,
  });
  py.stdin!.on("error", () => {}); // 子プロセスが先に終了した際の EPIPE を無視（失敗は終了コードで検知）
  py.stdin!.end(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  readProgress(py.stderr!, (payload) => {
    onProgress?.(JSON.parse(payload));
  });
  const [out] = await Promise.all([text(py.stdout!), waitForExit(py, "separate.py")]);
  return JSON.parse(out);
}

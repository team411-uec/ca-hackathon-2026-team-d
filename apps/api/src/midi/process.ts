import { type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";

export const PROGRESS = "[progress]";

export const waitForExit = (p: ChildProcess, name: string) =>
  new Promise<void>((resolve, reject) => {
    p.on("error", reject);
    p.on("close", (code: number) =>
      code === 0 ? resolve() : reject(new Error(`${name} exited with ${code}`)),
    );
  });

export const readProgress = (stream: Readable, onProgress: (payload: string) => void) => {
  createInterface({ input: stream }).on("line", (line: string) => {
    if (!line.startsWith(PROGRESS)) {
      console.error(line);
      return;
    }
    onProgress(line.slice(PROGRESS.length));
  });
};

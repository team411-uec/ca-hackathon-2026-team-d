// 録音した音声から歌声の基本周波数（Hz）を推定する。アルゴリズムは YIN。

const MIN_FREQ = 65; // C2 付近。これより低い音は無視する
const MAX_FREQ = 1050; // C6 付近。これより高い音は無視する
const FRAME_SIZE = 2048;
const HOP_SIZE = 2048;
const RMS_THRESHOLD = 0.01; // これより小さいフレームは無音として飛ばす
const YIN_THRESHOLD = 0.15;

/** 録音データの音の高さ（Hz）を返す。判定できなければ null */
export async function detectPitch(blob: Blob): Promise<number | null> {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    return detectPitchFromSamples(buffer.getChannelData(0), buffer.sampleRate);
  } finally {
    void context.close();
  }
}

export function detectPitchFromSamples(samples: Float32Array, sampleRate: number): number | null {
  const tauMin = Math.floor(sampleRate / MAX_FREQ);
  const tauMax = Math.ceil(sampleRate / MIN_FREQ);
  const work = new Float32Array(tauMax + 2);
  const pitches: number[] = [];

  for (let start = 0; start + FRAME_SIZE + tauMax + 1 <= samples.length; start += HOP_SIZE) {
    if (rms(samples, start) < RMS_THRESHOLD) continue;
    const pitch = yin(samples, start, sampleRate, tauMin, tauMax, work);
    if (pitch !== null) pitches.push(pitch);
  }

  // フレームごとの推定値の中央値を取り、出だしのノイズや一瞬のブレを除く
  return pitches.length > 0 ? median(pitches) : null;
}

function rms(samples: Float32Array, start: number): number {
  let sum = 0;
  for (let i = start; i < start + FRAME_SIZE; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / FRAME_SIZE);
}

function yin(
  samples: Float32Array,
  start: number,
  sampleRate: number,
  tauMin: number,
  tauMax: number,
  d: Float32Array,
): number | null {
  // 1. 差分関数
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let sum = 0;
    for (let i = start; i < start + FRAME_SIZE; i++) {
      const delta = samples[i] - samples[i + tau];
      sum += delta * delta;
    }
    d[tau] = sum;
  }

  // 2. 累積平均で正規化
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    running += d[tau];
    d[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }

  // 3. しきい値を下回る最初の谷を周期とする
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (d[tau] < YIN_THRESHOLD) {
      while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++;
      return sampleRate / refine(d, tau);
    }
  }
  return null;
}

/** 放物線補間で周期をサンプル単位より細かく求める */
function refine(d: Float32Array, tau: number): number {
  const a = d[tau - 1];
  const b = d[tau];
  const c = d[tau + 1];
  const denominator = a - 2 * b + c;
  return denominator === 0 ? tau : tau + (a - c) / (2 * denominator);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

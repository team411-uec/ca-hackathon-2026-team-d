import { type RefObject, useEffect } from "react";

// 音量（dB）を 0〜1 の光の強さに変換する範囲。
// -60dB 以下（ほぼ無音）で 0、-10dB 以上（かなり大きな声）で 1
const SILENT_DB = -60;
const LOUD_DB = -10;
// 光が強くなるときは素早く、弱くなるときはゆっくり変える（チラつき防止）
const ATTACK = 0.5;
const RELEASE = 0.1;

/**
 * マイクの音量を測り、target 要素の CSS 変数 --level（0〜1）に毎フレーム書き込む。
 * 1 秒に 60 回ほど変わる値なので、state を使わずに直接書き換えて再描画を避ける。
 */
export function useAudioLevel(
  stream: MediaStream | null,
  targetRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const target = targetRef.current;
    if (!stream || !target) return;

    const context = new AudioContext();
    void context.resume();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    const samples = new Float32Array(analyser.fftSize);
    let level = 0;
    let frameId = 0;

    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const db = 20 * Math.log10(Math.sqrt(sum / samples.length) + 1e-8);
      const goal = Math.min(1, Math.max(0, (db - SILENT_DB) / (LOUD_DB - SILENT_DB)));

      level += (goal - level) * (goal > level ? ATTACK : RELEASE);
      target.style.setProperty("--level", level.toFixed(3));
      frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(frameId);
      source.disconnect();
      void context.close();
      target.style.setProperty("--level", "0");
    };
  }, [stream, targetRef]);
}

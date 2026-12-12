/** 指定した周波数の音を鳴らす */
export function playNote(frequency: number, duration = 1.5) {
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "triangle";
  oscillator.frequency.value = frequency;

  // 鳴り始めと終わりで「プツッ」というノイズが出ないよう、音量をなめらかに変える
  const now = context.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.3, now + 0.02);
  gain.gain.setValueAtTime(0.3, now + duration - 0.3);
  gain.gain.linearRampToValueAtTime(0, now + duration);

  oscillator.connect(gain).connect(context.destination);
  oscillator.onended = () => void context.close();
  oscillator.start(now);
  oscillator.stop(now + duration);
}

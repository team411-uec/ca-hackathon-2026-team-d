// 半音の数（0〜11）に対応する音程の名前
const INTERVAL_NAMES = [
  "同じ高さ",
  "短2度",
  "長2度",
  "短3度",
  "長3度",
  "完全4度",
  "増4度",
  "完全5度",
  "短6度",
  "長6度",
  "短7度",
  "長7度",
];

/** 半音の差を「短3度」「1オクターブと長2度」のような音程の名前にする（向きは含めない） */
export function describeInterval(semitones: number): string {
  const abs = Math.abs(semitones);
  const octaves = Math.floor(abs / 12);
  const rest = abs % 12;
  if (abs === 0) return INTERVAL_NAMES[0];
  if (rest === 0) return `${octaves}オクターブ`;
  return octaves > 0 ? `${octaves}オクターブと${INTERVAL_NAMES[rest]}` : INTERVAL_NAMES[rest];
}

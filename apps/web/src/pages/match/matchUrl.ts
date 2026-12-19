/** QR に入れる URL。スマホ標準のカメラで読んでも、このページが開く */
export function toMatchUrl(code: string): string {
  return `${window.location.origin}/match#${code}`;
}

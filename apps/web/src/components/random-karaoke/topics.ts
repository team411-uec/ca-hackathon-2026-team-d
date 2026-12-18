export interface Topic {
  id: string;
  label: string;
  /** Dot colour in the list (Figma Ellipse 24-30). Hex values are read off the screenshot. */
  color: string;
}

/** Same order as the list in the design, top to bottom. */
export const TOPICS: readonly Topic[] = [
  { id: "mimic", label: "モノマネをしながら", color: "#ff8a8a" },
  { id: "falsetto", label: "すべてを裏声で", color: "#f3b3d6" },
  { id: "growl", label: "ガナリを効かせて！", color: "#d4c2db" },
  { id: "emotion", label: "感情を全力で込めて", color: "#b5c6e8" },
  { id: "request", label: "リクエストを聞こう", color: "#b0dce0" },
  { id: "seasonal", label: "季節にかかわる曲にしよう", color: "#c5e3b5" },
  { id: "loud", label: "出来る限り大声で", color: "#fcd68e" },
];

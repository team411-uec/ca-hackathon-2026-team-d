import type { Mark } from "../../stores/mySongs";

/** 選んだ印の付いた曲を上に集める。その中では、もう片方の印もある曲を先にする */
export function sortByMark<T extends Record<Mark, boolean>>(songs: T[], mark: Mark): T[] {
  const other = mark === "sing" ? "like" : "sing";
  const score = (song: T) => (song[mark] ? 2 : 0) + (song[other] ? 1 : 0);
  return songs.toSorted((a, b) => score(b) - score(a));
}

// 自分が登録した曲を管理するストア。使い方は pitchNotes.ts と同じ。
//
// 次にカラオケへ行くときも使うので、タブを閉じても残る localStorage に保存する。

import { useSyncExternalStore } from "react";
import { MAX_NAME_LENGTH, MAX_SONGS, type Profile } from "../lib/matchCode";
import { songKey, type SongInfo } from "../lib/matchSongs";

/** 登録した曲はすべて「知ってる」。sing と like はそれに重ねて付ける印 */
export type MySong = SongInfo & { sing: boolean; like: boolean };
export type Mark = "sing" | "like";

export type MySongs = {
  /** 同じ人の QR を読み直したと分かるようにするための番号 */
  id: number;
  name: string;
  /** 新しい順 */
  songs: MySong[];
};

const STORAGE_KEY = "my-songs";
const listeners = new Set<() => void>();
let mySongs: MySongs = load();

function load(): MySongs {
  const empty: MySongs = {
    id: crypto.getRandomValues(new Uint32Array(1))[0],
    name: "",
    songs: [],
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...empty, ...(JSON.parse(raw) as Partial<MySongs>) } : empty;
  } catch {
    return empty;
  }
}

function update(patch: Partial<MySongs>) {
  mySongs = { ...mySongs, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mySongs));
  } catch {
    // 保存できなくても、メモリ上のデータでアプリは動き続ける
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setMyName(name: string) {
  update({ name: name.slice(0, MAX_NAME_LENGTH) });
}

/** mark を渡すと、その印を付けて登録する */
export function addSong(song: SongInfo, mark?: Mark) {
  const exists = mySongs.songs.some((item) => songKey(item) === songKey(song));
  if (exists || mySongs.songs.length >= MAX_SONGS) return;
  update({ songs: [{ ...song, sing: mark === "sing", like: mark === "like" }, ...mySongs.songs] });
}

export function toggleSong(id: number, mark: Mark) {
  update({
    songs: mySongs.songs.map((song) => (song.id === id ? { ...song, [mark]: !song[mark] } : song)),
  });
}

export function removeSong(id: number) {
  update({ songs: mySongs.songs.filter((song) => song.id !== id) });
}

/** QR に入れる形にする */
export function toProfile(value: MySongs): Profile {
  return {
    id: value.id,
    name: value.name.trim(),
    songs: value.songs.map(({ id, sing, like }) => ({ id, sing, like })),
  };
}

export function useMySongs(): MySongs {
  return useSyncExternalStore(subscribe, () => mySongs);
}

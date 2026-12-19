// iTunes Search API で曲を探す。無料でキーも要らず、ブラウザから直接呼べる。

import { songKey, type SongInfo } from "./matchSongs";

const BASE_URL = "https://itunes.apple.com";
// 1 回の問い合わせで送る番号の数（API の上限は 200）
const LOOKUP_SIZE = 150;

type ITunesItem = {
  wrapperType: string;
  trackId?: number;
  trackName?: string;
  artistId?: number;
  artistName?: string;
  artworkUrl100?: string;
};

const songCache = new Map<number, SongInfo>();
// 問い合わせても見つからなかった番号。何度も聞き直さないために覚えておく
const missingIds = new Set<number>();

async function request(path: string, params: Record<string, string>): Promise<ITunesItem[]> {
  const query = new URLSearchParams({ country: "JP", lang: "ja_jp", ...params });
  const res = await fetch(`${BASE_URL}/${path}?${query}`);
  if (!res.ok) throw new Error(`iTunes API error: ${res.status}`);
  const data: { results: ITunesItem[] } = await res.json();
  return data.results;
}

function toSong(item: ITunesItem): SongInfo | null {
  if (item.wrapperType !== "track" || !item.trackId || !item.artistId) return null;
  return {
    id: item.trackId,
    title: item.trackName ?? "",
    artistId: item.artistId,
    artist: item.artistName ?? "",
    artwork: item.artworkUrl100 ?? "",
  };
}

/** 曲を探す。シングル版とアルバム版のような同じ曲は 1 件にまとめる */
export async function searchSongs(term: string): Promise<SongInfo[]> {
  const items = await request("search", { term, media: "music", entity: "song", limit: "30" });
  const songs = new Map<string, SongInfo>();
  for (const item of items) {
    const song = toSong(item);
    if (!song) continue;
    const key = songKey(song);
    if (!songs.has(key)) songs.set(key, song);
  }
  return [...songs.values()].slice(0, 15);
}

/** 曲番号から曲名を調べる。一度調べたものは問い合わせない */
export async function lookupSongs(ids: number[]): Promise<Map<number, SongInfo>> {
  const unknown = [...new Set(ids)].filter((id) => !songCache.has(id) && !missingIds.has(id));
  for (let i = 0; i < unknown.length; i += LOOKUP_SIZE) {
    const chunk = unknown.slice(i, i + LOOKUP_SIZE);
    const items = await request("lookup", { id: chunk.join(",") });
    for (const item of items) {
      const song = toSong(item);
      if (song) songCache.set(song.id, song);
    }
    for (const id of chunk) {
      if (!songCache.has(id)) missingIds.add(id);
    }
  }
  return new Map(songCache);
}

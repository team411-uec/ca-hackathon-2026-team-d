// 登録した曲の「かぶり」を集計する。画面や通信には依存しない。

import type { Profile, ProfileSong } from "./matchCode";

export type SongInfo = {
  id: number;
  title: string;
  artistId: number;
  artist: string;
  artwork: string;
};

// know / sing / like は「誰が当てはまるか」を 1 ビットずつ表す。
// 例: members[0] と members[2] なら 0b101
export type SongOverlap = { id: number; know: number; sing: number; like: number };

export type GroupResult = {
  /** total は登録している曲の数。QR に収まらず省いた曲も含む */
  members: { id: number; name: string; total: number }[];
  /** 2 人以上が知っている曲 */
  songs: SongOverlap[];
  /** 1 人だけが知っている曲。メンバーごとの一覧に使う */
  singles: SongOverlap[];
  /** QR に収まらず省いた、かぶりの曲の数 */
  omitted: number;
};

/** sing: 全員歌える / know: 全員知ってる / some: 一部の人だけ */
export type Tier = "sing" | "know" | "some";

const TIER_ORDER: Tier[] = ["sing", "know", "some"];

/** 同じ曲の表記ゆれ（全角・空白・記号・feat. の有無）をそろえる */
function normalizeTitle(title: string): string {
  const base = title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s*[([]feat\.?\s[^)\]]*[)\]]/g, "");
  // 記号だけの曲名は、記号を消すと空になるので元の表記を使う
  return base.replace(/[^\p{L}\p{N}()[\]]/gu, "") || base.trim();
}

/**
 * 同じ曲かどうかを決めるキー。
 * シングル版とアルバム版は iTunes の曲番号が違うので、アーティストと曲名で判定する。
 */
export function songKey(song: Pick<SongInfo, "artistId" | "title">): string {
  return `${song.artistId}|${normalizeTitle(song.title)}`;
}

export function countBits(mask: number): number {
  let count = 0;
  for (let rest = mask; rest > 0; rest >>>= 1) count += rest & 1;
  return count;
}

export function tierOf(song: SongOverlap, memberCount: number): Tier {
  if (countBits(song.sing) === memberCount) return "sing";
  if (countBits(song.know) === memberCount) return "know";
  return "some";
}

function compareSongs(memberCount: number) {
  const rank = (song: SongOverlap) => TIER_ORDER.indexOf(tierOf(song, memberCount));
  return (a: SongOverlap, b: SongOverlap) =>
    rank(a) - rank(b) ||
    countBits(b.know) - countBits(a.know) ||
    countBits(b.sing) - countBits(a.sing) ||
    countBits(b.like) - countBits(a.like) ||
    a.id - b.id;
}

/** 盛り上がりやすい順（全員歌える → 全員知ってる → 一部の人だけ）に並べる */
export function sortResult(result: GroupResult): GroupResult {
  const compare = compareSongs(result.members.length);
  return {
    ...result,
    songs: result.songs.toSorted(compare),
    singles: result.singles.toSorted(compare),
  };
}

/** 結果の中から、index 番目のメンバーが登録した曲を取り出す */
export function songsOfMember(result: GroupResult, index: number): ProfileSong[] {
  const bit = 1 << index;
  return [...result.songs, ...result.singles]
    .filter((song) => song.know & bit)
    .map(({ id, sing, like }) => ({ id, sing: (sing & bit) !== 0, like: (like & bit) !== 0 }));
}

/** 全員の曲を、2 人以上が知っている曲と 1 人だけの曲に分けて集める */
export function collectOverlaps(
  profiles: Profile[],
  songInfos: ReadonlyMap<number, SongInfo>,
): GroupResult {
  const songs = new Map<string, SongOverlap>();

  profiles.forEach((profile, index) => {
    const bit = 1 << index;
    for (const song of profile.songs) {
      const info = songInfos.get(song.id);
      // 曲名が分からない曲は、曲番号が同じときだけ同じ曲とみなす
      const key = info ? songKey(info) : `id:${song.id}`;
      const entry = songs.get(key) ?? { id: song.id, know: 0, sing: 0, like: 0 };
      entry.know |= bit;
      if (song.sing) entry.sing |= bit;
      if (song.like) entry.like |= bit;
      songs.set(key, entry);
    }
  });

  const all = [...songs.values()];
  return sortResult({
    members: profiles.map(({ id, name }, index) => ({
      id,
      name,
      total: all.filter((song) => song.know & (1 << index)).length,
    })),
    songs: all.filter((song) => countBits(song.know) >= 2),
    singles: all.filter((song) => countBits(song.know) === 1),
    omitted: 0,
  });
}

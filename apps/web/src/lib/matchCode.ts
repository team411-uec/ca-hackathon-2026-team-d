// 登録した曲を QR に入る短い文字列へ変換し、読み取った文字列から元に戻す。
//
// QR には「サイトの URL#p=…」（1 人分）か「サイトの URL#g=…」（グループの結果）を入れる。
// 曲名を入れると長くなりすぎるので、iTunes の曲番号だけを入れ、曲名は読んだ側が問い合わせる。
// 番号は小さい順に並べて前との差だけを書くと、さらに短くなる。

import { countBits, type GroupResult } from "./matchSongs.ts";

export type ProfileSong = { id: number; like: boolean; sing: boolean };
export type Profile = { id: number; name: string; songs: ProfileSong[] };

export type MatchCode =
  | { type: "profile"; profile: Profile }
  | { type: "group"; result: GroupResult };

export const MAX_SONGS = 100;
export const MAX_MEMBERS = 10;
export const MAX_NAME_LENGTH = 12;
/** グループの結果の最大文字数。これより長いと QR の目が細かくなり、読み取りにくい */
export const MAX_GROUP_CHARS = 1100;

// 形式を変えたら 1 増やす。古い形式の QR を読み間違えないため
const FORMAT_VERSION = 1;

class Writer {
  private bytes: number[] = [];

  /** 小さい数ほど短く書く（1 バイトに 7 ビットずつ） */
  number(value: number) {
    let rest = value;
    while (rest >= 128) {
      this.bytes.push((rest % 128) + 128);
      rest = Math.floor(rest / 128);
    }
    this.bytes.push(rest);
  }

  text(value: string) {
    const encoded = new TextEncoder().encode(value);
    this.number(encoded.length);
    this.bytes.push(...encoded);
  }

  /** URL に使える文字だけの base64 にする */
  toString() {
    return btoa(String.fromCharCode(...this.bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  }
}

class Reader {
  private bytes: Uint8Array;
  private position = 0;

  constructor(code: string) {
    const binary = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
    this.bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }

  private byte() {
    if (this.position >= this.bytes.length) throw new Error("途中で切れている");
    return this.bytes[this.position++];
  }

  number(max = Number.MAX_SAFE_INTEGER) {
    let value = 0;
    let scale = 1;
    for (;;) {
      const byte = this.byte();
      value += (byte % 128) * scale;
      if (value > max) throw new Error("数が大きすぎる");
      if (byte < 128) return value;
      scale *= 128;
      if (scale > max) throw new Error("数が長すぎる");
    }
  }

  text(maxLength: number) {
    const length = this.number(maxLength * 4);
    const encoded = Uint8Array.from({ length }, () => this.byte());
    return new TextDecoder("utf-8", { fatal: true }).decode(encoded).slice(0, maxLength);
  }

  end() {
    if (this.position !== this.bytes.length) throw new Error("余分なデータがある");
  }
}

/** 曲番号は小さい順に並んでいるので、前より大きくなければ壊れている */
function nextId(previous: number, difference: number): number {
  const id = previous + difference;
  if (id <= previous || !Number.isSafeInteger(id)) throw new Error("曲番号がおかしい");
  return id;
}

const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;

export function encodeProfile(profile: Profile): string {
  const writer = new Writer();
  writer.number(FORMAT_VERSION);
  writer.number(profile.id);
  writer.text(profile.name);

  writer.number(profile.songs.length);
  let previous = 0;
  for (const song of profile.songs.toSorted(byId)) {
    writer.number((song.id - previous) * 4 + (song.sing ? 2 : 0) + (song.like ? 1 : 0));
    previous = song.id;
  }
  return `p=${writer}`;
}

function writeGroup(result: GroupResult): string {
  const writer = new Writer();
  writer.number(FORMAT_VERSION);
  writer.number(result.members.length);
  for (const member of result.members) {
    writer.number(member.id);
    writer.text(member.name);
    writer.number(member.total);
  }

  writer.number(result.songs.length);
  let previous = 0;
  for (const song of result.songs.toSorted(byId)) {
    writer.number(song.id - previous);
    writer.number(song.know);
    writer.number(song.sing);
    writer.number(song.like);
    previous = song.id;
  }

  // 1 人だけの曲は、3 つの印の代わりに「持ち主の順番と印」を 1 つの数で書いて短くする
  writer.number(result.singles.length);
  previous = 0;
  for (const song of result.singles.toSorted(byId)) {
    writer.number(song.id - previous);
    writer.number(Math.log2(song.know) * 4 + (song.sing ? 2 : 0) + (song.like ? 1 : 0));
    previous = song.id;
  }
  writer.number(result.omitted);
  return `g=${writer}`;
}

/**
 * 長すぎるときは、1 人だけの曲 → かぶりの少ない曲の順に省く。result は並べ替え済みのものを渡す。
 * dropped は省いた曲の合計
 */
export function encodeGroup(
  result: GroupResult,
  maxChars = MAX_GROUP_CHARS,
): { code: string; dropped: number } {
  const overlapCount = result.songs.length;
  const total = overlapCount + result.singles.length;
  const encode = (count: number) => {
    const songs = result.songs.slice(0, count);
    return writeGroup({
      ...result,
      songs,
      singles: result.singles.slice(0, Math.max(0, count - overlapCount)),
      omitted: result.omitted + overlapCount - songs.length,
    });
  };

  const whole = encode(total);
  if (whole.length <= maxChars) return { code: whole, dropped: 0 };
  // 収まる曲数を二分探索で探す（fits 曲なら収まり、over 曲だと長すぎる）
  let fits = 0;
  let over = total;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    if (encode(middle).length <= maxChars) fits = middle;
    else over = middle;
  }
  return { code: encode(fits), dropped: total - fits };
}

function readProfile(reader: Reader): Profile {
  const id = reader.number();
  const name = reader.text(MAX_NAME_LENGTH);

  const songs: ProfileSong[] = [];
  const songCount = reader.number(MAX_SONGS);
  let previous = 0;
  for (let i = 0; i < songCount; i++) {
    const value = reader.number();
    previous = nextId(previous, Math.floor(value / 4));
    songs.push({ id: previous, sing: value % 4 >= 2, like: value % 2 === 1 });
  }
  return { id, name, songs };
}

function readGroup(reader: Reader): GroupResult {
  const memberCount = reader.number(MAX_MEMBERS);
  if (memberCount < 2) throw new Error("人数が足りない");
  const members = Array.from({ length: memberCount }, () => ({
    id: reader.number(),
    name: reader.text(MAX_NAME_LENGTH),
    total: reader.number(MAX_SONGS),
  }));
  if (new Set(members.map(({ id }) => id)).size !== memberCount) {
    throw new Error("同じ人が 2 回入っている");
  }
  const everyone = 2 ** memberCount - 1;

  const songs: GroupResult["songs"] = [];
  const songCount = reader.number(MAX_SONGS * MAX_MEMBERS);
  let previous = 0;
  for (let i = 0; i < songCount; i++) {
    previous = nextId(previous, reader.number());
    const know = reader.number(everyone);
    const sing = reader.number(everyone);
    const like = reader.number(everyone);
    if (countBits(know) < 2 || (sing | like) & ~know) throw new Error("印がおかしい");
    songs.push({ id: previous, know, sing, like });
  }

  const singles: GroupResult["singles"] = [];
  const singleCount = reader.number(MAX_SONGS * MAX_MEMBERS);
  previous = 0;
  for (let i = 0; i < singleCount; i++) {
    previous = nextId(previous, reader.number());
    const value = reader.number(memberCount * 4 - 1);
    const know = 1 << Math.floor(value / 4);
    singles.push({
      id: previous,
      know,
      sing: value % 4 >= 2 ? know : 0,
      like: value % 2 === 1 ? know : 0,
    });
  }
  if (new Set([...songs, ...singles].map(({ id }) => id)).size !== songs.length + singles.length) {
    throw new Error("同じ曲が 2 回入っている");
  }
  return { members, songs, singles, omitted: reader.number(MAX_SONGS * MAX_MEMBERS) };
}

/** 読み取った文字列（URL 全体でも # より後ろだけでもよい）を元に戻す。ハモカラの QR でなければ null */
export function decodeMatchCode(text: string): MatchCode | null {
  const matched = /(?:^|#)([pg])=([\w-]+)$/.exec(text.trim());
  if (!matched) return null;
  try {
    const reader = new Reader(matched[2]);
    if (reader.number() !== FORMAT_VERSION) return null;
    const code: MatchCode =
      matched[1] === "p"
        ? { type: "profile", profile: readProfile(reader) }
        : { type: "group", result: readGroup(reader) };
    reader.end();
    return code;
  } catch {
    return null;
  }
}

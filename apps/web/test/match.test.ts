import assert from "node:assert/strict";
import { test } from "node:test";
import jsQRModule from "jsqr";
import qrcode from "qrcode-generator";
import {
  decodeMatchCode,
  encodeGroup,
  encodeProfile,
  MAX_GROUP_CHARS,
  type Profile,
} from "../src/lib/matchCode.ts";
import {
  collectOverlaps,
  songKey,
  songsOfMember,
  sortResult,
  tierOf,
  type GroupResult,
  type SongInfo,
} from "../src/lib/matchSongs.ts";

// Node では CommonJS の default が 1 段深くなる
const jsQR = ((jsQRModule as unknown as { default?: unknown }).default ??
  jsQRModule) as typeof jsQRModule;

const URL_PREFIX = "https://feat-song-match.hamokara.pages.dev/match#";

const info = (id: number, title: string, artistId = 1): SongInfo => ({
  id,
  title,
  artistId,
  artist: `artist${artistId}`,
  artwork: "",
});

const profile = (id: number, songs: [number, string?][]): Profile => ({
  id,
  name: `人${id}`,
  songs: songs.map(([songId, marks = ""]) => ({
    id: songId,
    sing: marks.includes("s"),
    like: marks.includes("l"),
  })),
});

/** 実際の番号の範囲（約 70 億まで）に散らばった、上限いっぱいの登録内容 */
function fullProfile(id: number): Profile {
  return {
    id,
    name: "あいうえおかきくけこさし",
    songs: Array.from({ length: 100 }, (_, i) => ({
      id: 200_000_000 + i * 68_000_003,
      sing: i % 2 === 0,
      like: i % 3 === 0,
    })),
  };
}

/** QR を画像にして読み取る */
function scan(text: string) {
  const qr = qrcode(0, "L");
  qr.addData(text, "Byte");
  qr.make();
  const scale = 4;
  const margin = 4;
  const size = (qr.getModuleCount() + margin * 2) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / scale) - margin;
      const col = Math.floor(x / scale) - margin;
      const inside = row >= 0 && col >= 0 && row < qr.getModuleCount() && col < qr.getModuleCount();
      if (inside && qr.isDark(row, col)) pixels.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  return { text: jsQR(pixels, size, size)?.data, modules: qr.getModuleCount() };
}

test("1人分を変換して戻すと同じ内容になる", () => {
  const original = profile(4_294_967_295, [
    [6_848_536_413, "sl"],
    [1_570_203_813, "s"],
    [5, "l"],
    [9],
  ]);
  const decoded = decodeMatchCode(URL_PREFIX + encodeProfile(original));
  assert.deepEqual(decoded, {
    type: "profile",
    profile: {
      ...original,
      songs: original.songs.toSorted((a, b) => a.id - b.id),
    },
  });
});

test("壊れた文字列や別のQRはnullになる", () => {
  const code = encodeProfile(profile(1, [[100], [200]]));
  assert.equal(decodeMatchCode(code.slice(0, -3)), null);
  assert.equal(decodeMatchCode(`${code}AAAA`), null);
  assert.equal(decodeMatchCode("https://example.com/"), null);
  assert.equal(decodeMatchCode("p="), null);
  assert.equal(decodeMatchCode("p=AgEB"), null); // 形式の番号が違う
  assert.equal(decodeMatchCode("p=_____________"), null);
});

/** 数の並びをそのまま QR の文字列にする（127 以下は 1 バイトで 1 つの数になる） */
const raw = (type: "p" | "g", bytes: number[]) =>
  `${type}=${Buffer.from(bytes).toString("base64url")}`;

test("細工された1人分のコードはnullになる", () => {
  // 版, 人の番号, 名前の長さ, 曲数, 曲（番号の差×4＋印）…
  assert.notEqual(decodeMatchCode(raw("p", [1, 5, 0, 2, 4, 4])), null);
  // 終わらない数（直す前は NaN になっていた）
  assert.equal(decodeMatchCode(raw("p", [1, ...Array(200).fill(0x80), 0, 0, 0])), null);
  assert.equal(decodeMatchCode(raw("p", [1, 5, 0, 1, 3])), null); // 曲番号が 0
  assert.equal(decodeMatchCode(raw("p", [1, 5, 0, 2, 4, 0])), null); // 同じ曲が 2 回
  assert.equal(decodeMatchCode(raw("p", [1, 5, 0, 101, ...Array(101).fill(4)])), null); // 曲が多すぎる
  assert.equal(decodeMatchCode(raw("p", [1, 5, 1, 0xff, 0])), null); // 名前が文字として読めない
});

test("細工されたグループのコードはnullになる", () => {
  // 版, 人数, 人（番号, 名前の長さ, 曲数）…
  const two = [1, 2, 5, 0, 9, 6, 0, 9];
  // かぶりの曲数, 曲（差, 知ってる, 歌える, 好き）…, 1 人だけの曲数, 曲（差, 持ち主×4＋印）…, 省いた数
  assert.notEqual(decodeMatchCode(raw("g", [...two, 1, 7, 3, 1, 0, 1, 8, 4, 0])), null);
  assert.equal(decodeMatchCode(raw("g", [1, 0, 0, 0, 0])), null); // 0 人
  assert.equal(decodeMatchCode(raw("g", [1, 2, 5, 0, 9, 5, 0, 9, 0, 0, 0])), null); // 同じ人が 2 人
  assert.equal(decodeMatchCode(raw("g", [...two, 1, 7, 1, 0, 0, 0, 0])), null); // 1 人なのにかぶり
  assert.equal(
    decodeMatchCode(raw("g", [1, 3, 5, 0, 9, 6, 0, 9, 7, 0, 9, 1, 7, 3, 4, 0, 0, 0])),
    null,
  ); // 知らない人が歌える
  assert.equal(decodeMatchCode(raw("g", [...two, 1, 7, 3, 0, 0, 1, 7, 4, 0])), null); // 両方に同じ曲
  assert.equal(decodeMatchCode(raw("g", [...two, 0, 1, 7, 8, 0])), null); // いない人の曲
});

test("版違いは同じ曲、カバーや別バージョンは別の曲", () => {
  assert.equal(
    songKey(info(1, "ノンブレス・オブリージュ")),
    songKey(info(2, "ノンブレス･オブリージュ ")),
  );
  assert.equal(songKey(info(1, "曲 (feat. 初音ミク)")), songKey(info(2, "曲")));
  assert.notEqual(songKey(info(1, "ひまわりの約束", 1)), songKey(info(2, "ひまわりの約束", 2)));
  assert.notEqual(
    songKey(info(1, "ひまわりの約束")),
    songKey(info(2, "ひまわりの約束 (evergreen ver.)")),
  );
  assert.notEqual(songKey(info(1, "!!!")), songKey(info(2, "???")));
});

test("2人のかぶりは、曲番号が違う版でも見つかる", () => {
  const infos = new Map(
    [info(10, "A"), info(11, "A"), info(20, "B"), info(30, "C")].map((s) => [s.id, s]),
  );
  const result = collectOverlaps(
    [
      profile(1, [
        [10, "s"],
        [20, "l"],
      ]),
      profile(2, [[11, "s"], [20], [30]]),
    ],
    infos,
  );
  assert.deepEqual(result.songs, [
    { id: 10, know: 0b11, sing: 0b11, like: 0 },
    { id: 20, know: 0b11, sing: 0, like: 0b01 },
  ]);
  assert.deepEqual(result.singles, [{ id: 30, know: 0b10, sing: 0, like: 0 }]);
  assert.deepEqual(
    result.members.map(({ total }) => total),
    [2, 3],
  );
});

test("4人のかぶりは、全員歌える・全員知ってる・一部の順に並ぶ", () => {
  const infos = new Map(
    [info(1, "一部"), info(2, "全員知"), info(3, "全員歌"), info(4, "1人")].map((s) => [s.id, s]),
  );
  const result = collectOverlaps(
    [
      profile(1, [
        [1, "s"],
        [2, "s"],
        [3, "s"],
        [4, "s"],
      ]),
      profile(2, [[1, "s"], [2], [3, "s"]]),
      profile(3, [[1, "s"], [2], [3, "s"]]),
      profile(4, [[2], [3, "s"]]),
    ],
    infos,
  );
  assert.deepEqual(
    result.songs.map((s) => [s.id, tierOf(s, 4)]),
    [
      [3, "sing"],
      [2, "know"],
      [1, "some"],
    ],
  );
});

test("グループの結果を変換して戻すと同じ一覧になる", () => {
  const songs = [
    profile(1, [[50, "sl"], [60], [70]]),
    profile(2, [
      [50, "s"],
      [60, "s"],
    ]),
    profile(3, [[50, "s"], [70]]),
  ];
  const result = collectOverlaps(songs, new Map());
  const decoded = decodeMatchCode(encodeGroup(result).code);
  assert.equal(decoded?.type, "group");
  assert.deepEqual(sortResult((decoded as { result: GroupResult }).result), result);
});

test("配った結果から、メンバーごとの全曲を取り出せる", () => {
  const profiles = [profile(1, [[50, "sl"], [60], [75, "l"]]), profile(2, [[50], [80, "s"]])];
  const decoded = decodeMatchCode(encodeGroup(collectOverlaps(profiles, new Map())).code);
  const { result } = decoded as { result: GroupResult };
  profiles.forEach(({ songs }, index) => {
    const actual = songsOfMember(result, index).toSorted((a, b) => a.id - b.id);
    assert.deepEqual(actual, songs);
    assert.equal(result.members[index].total, songs.length);
  });
});

test("4人が30曲ずつ登録しても、全員の全曲がQRに入る", () => {
  // 10 曲は全員共通、20 曲は 1 人だけの曲
  const profiles = Array.from({ length: 4 }, (_, member) => ({
    ...fullProfile(4_000_000_000 + member),
    songs: Array.from({ length: 30 }, (_, i) => ({
      id: 200_000_000 + (i < 10 ? i : i + member * 20) * 68_000_003,
      sing: i % 2 === 0,
      like: i % 3 === 0,
    })),
  }));
  const { code, dropped } = encodeGroup(collectOverlaps(profiles, new Map()));
  const scanned = scan(URL_PREFIX + code);
  console.log(`4人×30曲: ${code.length}文字, 1辺${scanned.modules}マス, ${dropped}曲を省略`);
  assert.equal(dropped, 0);
  assert.equal(scanned.text, URL_PREFIX + code);
});

test("入りきらないときは、かぶりより先に1人だけの曲を省く", () => {
  const profiles = [profile(1, [[10], [20], [30, "s"], [40]]), profile(2, [[10], [20], [50]])];
  const result = collectOverlaps(profiles, new Map());
  const full = encodeGroup(result).code.length;
  const { code, dropped } = encodeGroup(result, full - 1);
  const received = (decodeMatchCode(code) as { result: GroupResult }).result;
  assert.ok(dropped > 0);
  assert.equal(received.songs.length, 2);
  assert.equal(received.omitted, 0);
  assert.equal(received.singles.length, 3 - dropped);
  assert.equal(received.members[0].total, 4);
});

test("上限いっぱいの1人分のQRを読み取れる", () => {
  const code = URL_PREFIX + encodeProfile(fullProfile(4_000_000_000));
  const scanned = scan(code);
  console.log(`1人分: ${code.length}文字, 1辺${scanned.modules}マス`);
  assert.equal(scanned.text, code);
});

test("10人の結果は優先順の低い曲から省かれ、QRを読み取れる", () => {
  const profiles = Array.from({ length: 10 }, (_, i) => fullProfile(4_000_000_000 + i));
  // 最後の人だけ半分しか知らない → 残り半分は「一部の人だけ」になる
  profiles[9].songs = profiles[9].songs.slice(50);
  const result = collectOverlaps(profiles, new Map());
  const { code, dropped } = encodeGroup(result);
  const decoded = decodeMatchCode(code);
  assert.ok(code.length <= MAX_GROUP_CHARS);
  assert.ok(dropped > 0);
  assert.equal(decoded?.type, "group");
  const received = sortResult((decoded as { result: GroupResult }).result);
  assert.equal(received.omitted, dropped);
  assert.deepEqual(received.songs, result.songs.slice(0, received.songs.length));
  const scanned = scan(URL_PREFIX + code);
  console.log(`10人の結果: ${code.length}文字, 1辺${scanned.modules}マス, ${dropped}曲を省略`);
  assert.equal(scanned.text, URL_PREFIX + code);
});

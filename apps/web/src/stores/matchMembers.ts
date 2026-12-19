// QR で読み込んだ相手の登録内容と、配られたグループの結果を管理するストア。
//
// 一緒にカラオケへ行っている間だけ使うので、タブを閉じると消える sessionStorage に保存する。

import { useSyncExternalStore } from "react";
import { MAX_MEMBERS, type Profile } from "../lib/matchCode";
import type { GroupResult } from "../lib/matchSongs";

type MatchMembers = {
  /** 読み込んだ相手（自分は含まない） */
  members: Profile[];
  /** 代表の人から受け取った結果。これがある間は、自分で集計した結果の代わりに表示する */
  received: GroupResult | null;
};

const STORAGE_KEY = "match-members";
const listeners = new Set<() => void>();
let state: MatchMembers = load();

function load(): MatchMembers {
  const empty: MatchMembers = { members: [], received: null };
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? { ...empty, ...(JSON.parse(raw) as Partial<MatchMembers>) } : empty;
  } catch {
    return empty;
  }
}

function update(patch: Partial<MatchMembers>) {
  state = { ...state, ...patch };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 保存できなくても、メモリ上のデータでアプリは動き続ける
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 相手を追加する。同じ人なら新しい内容に置き換える。人数の上限を超えるときは false */
export function addMember(profile: Profile): boolean {
  const exists = state.members.some((member) => member.id === profile.id);
  // 上限には自分の 1 人分も含む
  if (!exists && state.members.length >= MAX_MEMBERS - 1) return false;
  update({
    members: exists
      ? state.members.map((member) => (member.id === profile.id ? profile : member))
      : [...state.members, profile],
    received: null,
  });
  return true;
}

export function removeMember(id: number) {
  update({ members: state.members.filter((member) => member.id !== id) });
}

export function setReceivedResult(received: GroupResult | null) {
  update({ received });
}

export function useMatchMembers(): MatchMembers {
  return useSyncExternalStore(subscribe, () => state);
}

// 保存した音を管理するストア。どのページからでも使える。
//
// データは「音 1 つ = 1 件」のフラットな一覧で、各音は groupId でグループ（フォルダのようなもの）に属する。
// 各音は単独のデータとして扱えるので、名前の変更・削除などは 1 件ずつ行う。
//
// 使い方:
//   const notes = usePitchNotes();    // すべての音（新しい順）
//   const groups = useNoteGroups();   // グループごとにまとめた一覧（新しい順）
//   saveNotes([{ name, note, kind: "original" }]);         // 新しいグループとして保存
//   saveNotes([{ name, note, kind: "edited" }], groupId);  // 既存のグループに追加
//   renameNote(id, "新しい名前");
//   removeNote(id);
//
// 保存先は sessionStorage なので、ページを再読み込みしても残り、タブを閉じると消える。

import { useSyncExternalStore } from "react";
import type { Note } from "../lib/notes";

export type SavedNote = {
  id: string;
  /** 所属するグループの id */
  groupId: string;
  /** 保存名 */
  name: string;
  /** 保存した時刻（ミリ秒） */
  createdAt: number;
  /** 音 */
  note: Note;
  /** original: 録音から判定した音 / edited: 高さを変えた音 */
  kind: "original" | "edited";
  /** 編集元の音の id（保存済みの音から作ったとき） */
  editedFrom?: string;
};

export type NoteGroup = {
  id: string;
  /** グループができた時刻 */
  createdAt: number;
  /** グループ内の音（新しい順） */
  notes: SavedNote[];
};

export type NewNote = Pick<SavedNote, "name" | "note" | "kind" | "editedFrom">;

const STORAGE_KEY = "pitch-notes";
const listeners = new Set<() => void>();
let notes: SavedNote[] = load();
let groups: NoteGroup[] = buildGroups(notes);

function load(): SavedNote[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedNote[]) : [];
  } catch {
    return [];
  }
}

function buildGroups(list: SavedNote[]): NoteGroup[] {
  const byGroup = new Map<string, SavedNote[]>();
  for (const note of list) {
    const items = byGroup.get(note.groupId);
    if (items) items.push(note);
    else byGroup.set(note.groupId, [note]);
  }
  return [...byGroup.entries()]
    .map(([id, items]) => ({
      id,
      createdAt: Math.min(...items.map((item) => item.createdAt)),
      notes: items.sort((a, b) => b.createdAt - a.createdAt),
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

function update(next: SavedNote[]) {
  notes = [...next].sort((a, b) => b.createdAt - a.createdAt);
  groups = buildGroups(notes);
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // 保存できなくても、メモリ上のデータでアプリは動き続ける
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** すべての音（新しい順） */
export function getPitchNotes(): SavedNote[] {
  return notes;
}

/** グループごとにまとめた一覧（新しい順） */
export function getNoteGroups(): NoteGroup[] {
  return groups;
}

/**
 * 音を保存する。groupId を省略すると新しいグループを作る。
 * 複数渡したときは、配列の後ろの音ほど新しい扱いになる。
 */
export function saveNotes(items: NewNote[], groupId: string = createId()): SavedNote[] {
  const now = Date.now();
  const created = items.map((item, index) => ({
    ...item,
    id: createId(),
    groupId,
    createdAt: now + index,
  }));
  update([...created, ...notes]);
  return created;
}

export function renameNote(id: string, name: string) {
  update(notes.map((note) => (note.id === id ? { ...note, name } : note)));
}

export function removeNote(id: string) {
  update(notes.filter((note) => note.id !== id));
}

/** すべての音（新しい順）を返し、変更があれば再描画するフック */
export function usePitchNotes(): SavedNote[] {
  return useSyncExternalStore(subscribe, getPitchNotes);
}

/** グループごとの一覧（新しい順）を返し、変更があれば再描画するフック */
export function useNoteGroups(): NoteGroup[] {
  return useSyncExternalStore(subscribe, getNoteGroups);
}

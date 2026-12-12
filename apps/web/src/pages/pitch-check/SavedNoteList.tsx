import { useCallback, useState } from "react";
import { type NoteGroup, type SavedNote, useNoteGroups } from "../../stores/pitchNotes";
import { NoteEditModal } from "./NoteEditModal";
import styles from "./PitchCheckPage.module.css";

const timeFormat = new Intl.DateTimeFormat("ja-JP", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** 重ねたカードを 1 枚ごとに下へずらす量（px）。CSS の .stackLayer1 / .stackLayer2 と合わせる */
const STACK_OFFSET = 6;

/** 保存した音をグループごとに新しい順で並べる。2 件以上のグループは重ねて表示し、押すと展開する */
export function SavedNoteList() {
  const groups = useNoteGroups();
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);

  const toggle = (groupId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const closeEditor = useCallback(() => setEditingId(null), []);

  return (
    <>
      {groups.length > 0 && (
        <ul className={styles.resultList}>
          {groups.map((group) => (
            <li key={group.id}>
              <GroupItem
                group={group}
                expanded={expandedIds.has(group.id)}
                onToggle={() => toggle(group.id)}
                onEdit={setEditingId}
              />
            </li>
          ))}
        </ul>
      )}
      {editingId && <NoteEditModal key={editingId} noteId={editingId} onClose={closeEditor} />}
    </>
  );
}

type GroupItemProps = {
  group: NoteGroup;
  expanded: boolean;
  onToggle: () => void;
  onEdit: (noteId: string) => void;
};

function GroupItem({ group, expanded, onToggle, onEdit }: GroupItemProps) {
  const [top, ...rest] = group.notes;

  // 1 件だけのグループはふつうのカード
  if (rest.length === 0) {
    return <NoteCard note={top} onClick={() => onEdit(top.id)} />;
  }

  // 展開中：グループ内の音を 1 件ずつのカードとして並べる
  if (expanded) {
    return (
      <div className={styles.group}>
        <button
          type="button"
          className={styles.groupHeader}
          onClick={onToggle}
          aria-expanded="true"
        >
          <span>{group.notes.length}件の音</span>
          <span>たたむ ▲</span>
        </button>
        <ul className={styles.groupList}>
          {group.notes.map((note) => (
            <li key={note.id}>
              <NoteCard note={note} onClick={() => onEdit(note.id)} />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // たたんだ状態：いちばん新しい音のカードの後ろに、カードがずれて重なって見える
  const layers = Math.min(rest.length, 2);
  return (
    // 外側：ずらした分の余白を確保する / 内側：後ろのカードを手前のカードと同じ大きさにそろえる
    <div style={{ paddingBottom: layers * STACK_OFFSET }}>
      <div className={styles.stack}>
        {Array.from({ length: layers }, (_, i) => (
          <div
            key={i}
            className={`${styles.stackLayer} ${styles[`stackLayer${i + 1}`]}`}
            aria-hidden="true"
          />
        ))}
        <NoteCard
          note={top}
          onClick={onToggle}
          count={group.notes.length}
          ariaLabel={`${top.name} ほか${rest.length}件。押して展開`}
        />
      </div>
    </div>
  );
}

type NoteCardProps = {
  note: SavedNote;
  onClick: () => void;
  /** 重なっているカードの枚数（たたんだグループの先頭のときだけ） */
  count?: number;
  ariaLabel?: string;
};

function NoteCard({ note, onClick, count, ariaLabel }: NoteCardProps) {
  return (
    <button
      type="button"
      className={styles.resultCard}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={count ? false : undefined}
    >
      <span className={styles.resultInfo}>
        <span className={styles.resultName}>{note.name}</span>
        <span className={styles.resultMeta}>
          <time dateTime={new Date(note.createdAt).toISOString()}>
            {timeFormat.format(note.createdAt)}
          </time>
          {note.kind === "edited" && <span className={styles.badge}>編集</span>}
          {count && <span className={styles.countBadge}>{count}件</span>}
        </span>
      </span>
      <span className={styles.resultNote}>
        <span className={styles.resultSolfege}>{note.note.solfege}</span>
        <span className={styles.resultNoteName}>{note.note.name}</span>
      </span>
    </button>
  );
}

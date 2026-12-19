import { useState } from "react";
import { encodeGroup, MAX_MEMBERS } from "../../lib/matchCode";
import {
  collectOverlaps,
  countBits,
  songsOfMember,
  sortResult,
  tierOf,
  type SongOverlap,
  type Tier,
} from "../../lib/matchSongs";
import { removeMember, setReceivedResult, useMatchMembers } from "../../stores/matchMembers";
import { toProfile, useMySongs } from "../../stores/mySongs";
import { Modal } from "../pitch-check/Modal";
import styles from "./MatchPage.module.css";
import { toMatchUrl } from "./matchUrl";
import { MemberModal } from "./MemberModal";
import { QrCode } from "./QrCode";
import { RemoveButton } from "./RemoveButton";
import { useSongInfos } from "./useSongInfos";

const TIERS: Tier[] = ["sing", "know", "some"];
const TIER_LABELS: Record<Tier, string> = {
  sing: "全員歌える",
  know: "全員知ってる",
  some: "一部の人が知ってる",
};

export function OverlapTab() {
  const mySongs = useMySongs();
  const { members, received } = useMatchMembers();
  const [isSharing, setIsSharing] = useState(false);
  /** 曲の一覧を開いているメンバー */
  const [openedId, setOpenedId] = useState<number | null>(null);

  const me = toProfile(mySongs);
  const isRegistered = me.songs.length > 0;
  // 自分が何も登録していないときは、読み込んだ人どうしのかぶりを出す
  const profiles = isRegistered ? [me, ...members] : members;

  const ids = (
    received ? [...received.songs, ...received.singles] : profiles.flatMap(({ songs }) => songs)
  ).map(({ id }) => id);
  const { infos, isError, retry } = useSongInfos(ids);

  if (!received && members.length === 0) {
    return <p className={styles.note}>相手のQRを読むと、ここにかぶりが出ます</p>;
  }

  const result = !infos ? null : received ? sortResult(received) : collectOverlaps(profiles, infos);
  const shared = isSharing && result ? encodeGroup(result) : null;
  const listed = received
    ? received.members.map((member, index) => ({
        ...member,
        songs: songsOfMember(received, index),
      }))
    : profiles.map((profile) => ({ ...profile, total: profile.songs.length }));
  const opened = listed.find(({ id }) => id === openedId);
  const hasOverlap = result !== null && result.songs.length > 0;

  const displayName = (member: { id: number; name: string }) =>
    member.id === me.id ? "自分" : member.name || "名前なし";

  /** 印の付いた人の名前を並べる */
  const namesOf = (mask: number) => {
    const all = result?.members ?? [];
    if (countBits(mask) === all.length) return "全員";
    return all
      .filter((_, index) => mask & (1 << index))
      .map(displayName)
      .join("・");
  };

  return (
    <>
      <section>
        <h2 className={styles.heading}>
          {received
            ? `受け取った結果（${listed.length}人）`
            : `メンバー（${listed.length}/${MAX_MEMBERS}人）`}
        </h2>
        <ul className={styles.chips}>
          {listed.map((member) => (
            <li key={member.id} className={styles.chip}>
              <button
                type="button"
                className={styles.chipName}
                aria-label={`${displayName(member)}の曲を見る`}
                onClick={() => setOpenedId(member.id)}
              >
                {displayName(member)}
              </button>
              {!received && member.id !== me.id && (
                <RemoveButton
                  label={`${displayName(member)}を外す`}
                  onClick={() => removeMember(member.id)}
                />
              )}
            </li>
          ))}
        </ul>
        {received && (
          <button
            type="button"
            className={styles.textButton}
            onClick={() => setReceivedResult(null)}
          >
            この結果を閉じる
          </button>
        )}
        {!received && !isRegistered && (
          <p className={styles.note}>「登録」で曲を追加すると、自分とのかぶりも出ます</p>
        )}
      </section>

      {isError && (
        <div role="alert">
          <p className={styles.error}>曲名を調べられませんでした。通信を確かめてください</p>
          <button type="button" className={styles.secondaryButton} onClick={retry}>
            もう一度調べる
          </button>
        </div>
      )}
      {!result && !isError && (
        <p className={styles.note} role="status">
          曲名を調べています…
        </p>
      )}
      {result && !hasOverlap && result.members.length >= 2 && (
        <p className={styles.note}>かぶりはありませんでした</p>
      )}

      {result && infos && hasOverlap && (
        <>
          {!received && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setIsSharing(true)}
            >
              結果をQRで配る
            </button>
          )}

          {TIERS.map((tier) => {
            const songs = result.songs.filter(
              (song) => tierOf(song, result.members.length) === tier,
            );
            if (songs.length === 0) return null;
            return (
              <section key={tier}>
                <h2 className={styles.heading}>
                  {TIER_LABELS[tier]}（{songs.length}曲）
                </h2>
                <ul className={styles.list}>
                  {songs.map((song) => {
                    const info = infos.get(song.id);
                    return (
                      <li key={song.id} className={styles.songItem}>
                        <span className={styles.title}>{info?.title ?? "曲名が分からない曲"}</span>
                        {info && <span className={styles.artist}>{info.artist}</span>}
                        <SongMembers song={song} tier={tier} namesOf={namesOf} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {result.omitted > 0 && (
            <p className={styles.note}>ほかに{result.omitted}曲のかぶりがあります</p>
          )}
        </>
      )}

      {opened && (
        <MemberModal
          name={displayName(opened)}
          songs={opened.songs}
          total={opened.total}
          infos={infos}
          isError={isError}
          onClose={() => setOpenedId(null)}
        />
      )}

      {shared && (
        <Modal labelledBy="share-title" onClose={() => setIsSharing(false)}>
          <h2 id="share-title" className={styles.modalTitle}>
            結果のQR
          </h2>
          <QrCode text={toMatchUrl(shared.code)} label="グループの結果のQR" />
          {shared.dropped > 0 && (
            <p className={styles.note}>
              QRに入りきらない{shared.dropped}曲を省きました（1人だけの曲が先）
            </p>
          )}
          <button type="button" className={styles.textButton} onClick={() => setIsSharing(false)}>
            閉じる
          </button>
        </Modal>
      )}
    </>
  );
}

type SongMembersProps = {
  song: SongOverlap;
  tier: Tier;
  namesOf: (mask: number) => string;
};

/** 見出しで分かること（全員歌える・全員知ってる）は書かず、違いのある所だけを出す */
function SongMembers({ song, tier, namesOf }: SongMembersProps) {
  const lines = [
    { label: "知ってる", mask: tier === "some" ? song.know : 0 },
    { label: "歌える", mask: tier === "sing" ? 0 : song.sing },
    { label: "好き", mask: song.like },
  ].filter(({ mask }) => mask > 0);

  return lines.map(({ label, mask }) => (
    <span key={label} className={styles.people}>
      {label}: {namesOf(mask)}
    </span>
  ));
}

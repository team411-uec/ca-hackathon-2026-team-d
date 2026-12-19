import type { ProfileSong } from "../../lib/matchCode";
import type { SongInfo } from "../../lib/matchSongs";
import { Modal } from "../pitch-check/Modal";
import styles from "./MatchPage.module.css";
import { sortByMark } from "./sortByMark";

type Props = {
  name: string;
  songs: ProfileSong[];
  /** 登録している曲の数。受け取った QR に入りきらなかった曲も含む */
  total: number;
  /** 曲名を調べ終わるまでは null */
  infos: ReadonlyMap<number, SongInfo> | null;
  isError: boolean;
  onClose: () => void;
};

/** メンバー 1 人が登録した曲の一覧 */
export function MemberModal({ name, songs, total, infos, isError, onClose }: Props) {
  return (
    <Modal labelledBy="member-title" onClose={onClose}>
      <h2 id="member-title" className={styles.modalTitle}>
        {name}の曲（{total}曲）
      </h2>
      {infos ? (
        <ul className={`${styles.list} ${styles.memberSongs}`} tabIndex={0}>
          {sortByMark(songs, "sing").map((song) => {
            const info = infos.get(song.id);
            return (
              <li key={song.id} className={styles.songItem}>
                <span className={styles.title}>{info?.title ?? "曲名が分からない曲"}</span>
                {info && <span className={styles.artist}>{info.artist}</span>}
                {(song.sing || song.like) && (
                  <span className={styles.memberMarks}>
                    {song.sing && <span className={styles.singLabel}>歌える</span>}
                    {song.like && <span className={styles.likeLabel}>好き</span>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.note}>
          {isError
            ? "曲名を調べられませんでした。閉じてから「もう一度調べる」を押してください"
            : "曲名を調べています…"}
        </p>
      )}
      {total > songs.length && (
        <p className={styles.note}>QRに入りきらなかった{total - songs.length}曲は出ていません</p>
      )}
      <button type="button" className={styles.textButton} onClick={onClose}>
        閉じる
      </button>
    </Modal>
  );
}

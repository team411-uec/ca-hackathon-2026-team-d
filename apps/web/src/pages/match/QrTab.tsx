import { encodeProfile, MAX_NAME_LENGTH } from "../../lib/matchCode";
import { setMyName, toProfile, useMySongs } from "../../stores/mySongs";
import styles from "./MatchPage.module.css";
import { toMatchUrl } from "./matchUrl";
import { QrCode } from "./QrCode";

export function QrTab() {
  const mySongs = useMySongs();
  const profile = toProfile(mySongs);

  return (
    <>
      <label className={styles.field}>
        名前
        <input
          type="text"
          className={styles.input}
          value={mySongs.name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="nickname"
          enterKeyHint="done"
          onChange={(event) => setMyName(event.target.value)}
          placeholder="相手に表示する名前"
        />
      </label>

      {profile.songs.length === 0 ? (
        <p className={styles.note}>「登録」で曲を追加すると、QRが出ます</p>
      ) : !profile.name ? (
        <p className={styles.note}>名前を入れると、QRが出ます</p>
      ) : (
        <>
          <QrCode text={toMatchUrl(encodeProfile(profile))} label="自分の登録内容のQR" />
          <p className={styles.note}>登録を変えたら、もう一度読んでもらってください</p>
        </>
      )}
    </>
  );
}

import karaoke from "../assets/icons/karaoke.svg";
import musicNotes from "../assets/icons/music-notes.svg";
import trebleClef from "../assets/icons/treble-clef.svg";
import { MenuCard } from "../components/ui/MenuCard";
import styles from "./HomePage.module.css";

export function HomePage() {
  return (
    <div className={styles.page}>
      <MenuCard to="/pitch" label="音取り" icon={musicNotes} />
      <MenuCard to="/pitch-check" label="ピッチ確認" icon={trebleClef} reverse />
      <MenuCard to="/karaoke" label="ランダムカラオケ" icon={karaoke} />
    </div>
  );
}

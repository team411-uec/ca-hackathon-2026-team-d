import { Link } from "react-router";
import styles from "./MenuCard.module.css";

type Props = {
  to: string; // 押したときの遷移先
  label: string; // ボタンの文字
  icon: string; // アイコン画像
  reverse?: boolean; // true のときアイコンを右側に置く
};

export function MenuCard({ to, label, icon, reverse = false }: Props) {
  return (
    <Link to={to} className={`${styles.card} ${reverse ? styles.reverse : ""}`}>
      <img src={icon} alt="" className={styles.icon} />
      <span className={styles.label}>{label}</span>
    </Link>
  );
}

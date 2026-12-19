import type { CSSProperties } from "react";
import { Link, useLocation } from "react-router";
import styles from "./Breadcrumbs.module.css";

// パスごとの表示名。ページを増やしたらここに追加する
const LABELS: Record<string, string> = {
  "/": "ホーム",
  "/pitch": "音取り",
  "/pitch/analyze": "解析",
  "/pitch-check": "ピッチ確認",
  "/karaoke": "ランダムカラオケ",
  "/match": "曲かぶり",
};

const NOT_FOUND_LABEL = "ページが見つかりません";

type Crumb = { path: string; label: string };

/** "/pitch/analyze" → ホーム / 音取り / 解析 のように、パスを上からたどって一覧にする */
function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const paths = ["/", ...segments.map((_, i) => `/${segments.slice(0, i + 1).join("/")}`)];
  const crumbs = paths
    .filter((path) => LABELS[path])
    .map((path) => ({ path, label: LABELS[path] }));

  // 今のページが一覧にないときは「見つかりません」を最後に付ける
  const current = paths[paths.length - 1];
  if (!LABELS[current]) crumbs.push({ path: current, label: NOT_FOUND_LABEL });
  return crumbs;
}

/** 五線譜の上に音符が並ぶようなパンくずリスト。階層が深いほど音符が一段ずつ上がる */
export function Breadcrumbs() {
  const { pathname } = useLocation();
  const crumbs = buildCrumbs(pathname);

  return (
    <nav className={styles.breadcrumbs} aria-label="パンくずリスト">
      {/* 五線譜は、音符と文字が並んでいる範囲（この箱の幅）にだけ引く */}
      <div className={styles.score}>
        <div className={styles.staff} aria-hidden="true" />
        <span className={styles.clef} aria-hidden="true" />
        <ol className={styles.list}>
          {crumbs.map((crumb, index) => {
            const isCurrent = index === crumbs.length - 1;
            return (
              <li
                key={crumb.path}
                className={`${styles.item} ${isCurrent ? styles.current : ""}`}
                // 音符を 1 段（線と間の半分 = 3px）ずつ上げる
                style={{ "--step": index } as CSSProperties}
              >
                <NoteIcon eighth={isCurrent} />
                {isCurrent ? (
                  <span className={styles.label} aria-current="page">
                    {crumb.label}
                  </span>
                ) : (
                  <Link to={crumb.path} className={styles.label}>
                    {crumb.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

/** 四分音符。eighth のときは旗のついた八分音符 */
function NoteIcon({ eighth }: { eighth: boolean }) {
  return (
    <svg className={styles.note} viewBox="0 0 16 26" width="16" height="26" aria-hidden="true">
      <ellipse cx="6" cy="21" rx="5.2" ry="3.8" transform="rotate(-20 6 21)" fill="currentColor" />
      <rect x="10" y="3" width="1.6" height="18" fill="currentColor" />
      {eighth && <path d="M11.6 3C12 7 16 8 14.5 13C15 9 12.5 8 11.6 6.5Z" fill="currentColor" />}
    </svg>
  );
}

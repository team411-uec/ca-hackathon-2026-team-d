import type { SearchResult } from "api";
import styles from "./SearchResultCard.module.css";

type Props = {
  result: SearchResult;
  onSelect?: (result: SearchResult) => void;
};

export function SearchResultCard({ result, onSelect }: Props) {
  return (
    <button type="button" className={styles.card} onClick={() => onSelect?.(result)}>
      <img src={result.thumbnail} alt="" className={styles.thumbnail} />
      <span className={styles.title}>{result.title}</span>
    </button>
  );
}

import styles from "./MatchPage.module.css";

type Props = { label: string; onClick: () => void };

export function RemoveButton({ label, onClick }: Props) {
  return (
    <button type="button" className={styles.removeButton} onClick={onClick} aria-label={label}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path
          d="M6 6l12 12M18 6L6 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

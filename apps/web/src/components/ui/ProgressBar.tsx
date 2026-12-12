import styles from "./ProgressBar.module.css";

type Props = {
  progress: number;
  label?: string;
};

export function ProgressBar({ progress, label }: Props) {
  return (
    <div className={styles.container}>
      <div className={styles.track}>
        <div
          className={styles.fill}
          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
        />
      </div>
      {label && <span className={styles.label}>{label}</span>}
    </div>
  );
}

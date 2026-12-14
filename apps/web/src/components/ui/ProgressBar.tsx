import styles from "./ProgressBar.module.css";

type Props = {
  progress: number;
  label?: string;
};

export function ProgressBar({ progress, label }: Props) {
  const normalizedProgress = Math.min(100, Math.max(0, progress));

  return (
    <div className={styles.container}>
      {label && <p className={styles.label}>{label}</p>}
      <p className={styles.percent}>{Math.round(normalizedProgress)}%</p>
      <div className={styles.track}>
        <div className={styles.fill} style={{ width: `${normalizedProgress}%` }} />
      </div>
    </div>
  );
}

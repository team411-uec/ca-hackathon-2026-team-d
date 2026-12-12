import { type ReactNode, useEffect } from "react";
import styles from "./Modal.module.css";

type Props = {
  children: ReactNode;
  /** モーダルの見出し要素の id（読み上げソフト向け） */
  labelledBy: string;
  /** 指定すると Esc キーで閉じられる */
  onClose?: () => void;
};

export function Modal({ children, labelledBy, onClose }: Props) {
  useEffect(() => {
    if (!onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}

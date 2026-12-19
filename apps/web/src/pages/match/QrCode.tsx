import qrcode from "qrcode-generator";
import { useMemo } from "react";
import styles from "./MatchPage.module.css";

// QR の周りに必要な余白（マスの数）。無いとカメラが QR の端を見つけられない
const MARGIN = 4;

type Props = { text: string; label: string };

export function QrCode({ text, label }: Props) {
  const { path, size } = useMemo(() => {
    // 0: 文字数に合う大きさを自動で選ぶ / L: 誤り訂正を最小にして、マスをなるべく大きくする
    const qr = qrcode(0, "L");
    qr.addData(text, "Byte");
    qr.make();
    const count = qr.getModuleCount();
    let path = "";
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.isDark(row, col)) path += `M${col + MARGIN} ${row + MARGIN}h1v1h-1z`;
      }
    }
    return { path, size: count + MARGIN * 2 };
  }, [text]);

  return (
    <svg
      className={styles.qr}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      <rect width={size} height={size} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

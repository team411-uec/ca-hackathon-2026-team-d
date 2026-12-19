import { useEffect, useEffectEvent, useRef, useState } from "react";
import { decodeMatchCode, type MatchCode } from "../../lib/matchCode";
import { Modal } from "../pitch-check/Modal";
import styles from "./MatchPage.module.css";

const SCAN_INTERVAL_MS = 150;
// 読み取りに使う画像の 1 辺の上限。大きいほど細かい QR を読めるが遅くなる
const CAMERA_SIZE = 900;
const PHOTO_SIZE = 1600;

type Crop = { x: number; y: number; width: number; height: number };

type Props = {
  onRead: (code: MatchCode) => void;
  onClose: () => void;
};

/** 画像の中の QR を文字列にする。jsqr は大きいので、読み取るときに初めて読み込む */
async function readQr(
  source: CanvasImageSource,
  crop: Crop,
  maxSize: number,
): Promise<string | null> {
  const { default: jsQR } = await import("jsqr");
  const scale = Math.min(1, maxSize / Math.max(crop.width, crop.height));
  const width = Math.round(crop.width * scale);
  const height = Math.round(crop.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data ?? null;
}

export function QrScanner({ onRead, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("カメラを準備しています…");

  /** 読み取れたら true */
  const handleText = (text: string) => {
    const code = decodeMatchCode(text);
    if (code) onRead(code);
    else setMessage("ハモカラのQRではありません");
    return code !== null;
  };
  const handleCameraText = useEffectEvent(handleText);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let stream: MediaStream | undefined;

    const scan = async () => {
      const video = videoRef.current;
      if (stopped || !video) return;
      if (video.videoWidth > 0) {
        // 画面に見えている中央の正方形だけを読む
        const size = Math.min(video.videoWidth, video.videoHeight);
        const crop = {
          x: (video.videoWidth - size) / 2,
          y: (video.videoHeight - size) / 2,
          width: size,
          height: size,
        };
        const text = await readQr(video, crop, CAMERA_SIZE);
        if (stopped || (text && handleCameraText(text))) return;
      }
      timer = window.setTimeout(() => void scan().catch(showCameraError), SCAN_INTERVAL_MS);
    };

    const showCameraError = () => {
      if (stopped) return;
      setMessage(
        "カメラを使えません。ブラウザの設定でカメラを許可するか、QRの画像を選んでください",
      );
    };

    const start = async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      const video = videoRef.current;
      if (stopped || !video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.srcObject = stream;
      await video.play();
      setMessage("相手のQRを枠いっぱいに映してください");
      await scan();
    };

    start().catch(showCameraError);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // 同じ画像をもう一度選べるようにする
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      const crop = { x: 0, y: 0, width: image.width, height: image.height };
      const text = await readQr(image, crop, PHOTO_SIZE);
      if (text) handleText(text);
      else setMessage("画像からQRを読み取れませんでした。QRを大きく写した画像を選んでください");
    } catch {
      setMessage("画像を開けませんでした");
    }
  };

  return (
    <Modal labelledBy="qr-scanner-title" onClose={onClose}>
      <h2 id="qr-scanner-title" className={styles.modalTitle}>
        QRを読む
      </h2>
      <video ref={videoRef} className={styles.camera} muted playsInline />
      <p className={styles.note} role="status">
        {message}
      </p>
      <label className={styles.secondaryButton}>
        QRの画像を選ぶ
        <input type="file" accept="image/*" className={styles.fileInput} onChange={handleFile} />
      </label>
      <button type="button" className={styles.textButton} onClick={onClose}>
        閉じる
      </button>
    </Modal>
  );
}

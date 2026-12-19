import { useEffect, useEffectEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { decodeMatchCode, MAX_MEMBERS, type MatchCode } from "../../lib/matchCode";
import { addMember, setReceivedResult } from "../../stores/matchMembers";
import { useMySongs } from "../../stores/mySongs";
import styles from "./MatchPage.module.css";
import { OverlapTab } from "./OverlapTab";
import { QrScanner } from "./QrScanner";
import { QrTab } from "./QrTab";
import { RegisterTab } from "./RegisterTab";

const TABS = [
  { id: "register", label: "登録" },
  { id: "qr", label: "自分のQR" },
  { id: "overlap", label: "かぶり" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function MatchPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { id: myId } = useMySongs();
  const [tab, setTab] = useState<TabId>("register");
  const [isScanning, setIsScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleRead = (code: MatchCode) => {
    setIsScanning(false);
    if (code.type === "profile" && code.profile.id === myId) {
      setMessage("自分のQRです。相手のQRを読んでください");
      return;
    }
    if (code.type === "group") {
      setReceivedResult(code.result);
      setMessage("グループの結果を読みました");
    } else if (addMember(code.profile)) {
      setMessage(`${code.profile.name}さんを追加しました`);
    } else {
      setMessage(`${MAX_MEMBERS}人までです。追加するには誰かを外してください`);
    }
    setTab("overlap");
  };

  const handleHash = useEffectEvent((value: string) => {
    const code = decodeMatchCode(value);
    if (code) handleRead(code);
    else setMessage("QRの内容を読めませんでした。もう一度読んでください");
    // 再読み込みしたときに、もう一度取り込まないように消しておく
    void navigate("/match", { replace: true });
  });

  // スマホ標準のカメラで QR を読むと、URL の # より後ろに相手の登録内容が入って開く
  useEffect(() => {
    if (hash) handleHash(hash);
  }, [hash]);

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>曲かぶり</h1>

      <div className={styles.segment} role="group" aria-label="表示の切り替え">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={styles.segmentButton}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setMessage(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {message && (
        <p className={styles.message} role="status">
          {message}
        </p>
      )}

      {tab !== "register" && (
        <button
          type="button"
          className={styles.primaryButton}
          onClick={() => {
            setIsScanning(true);
            setMessage(null);
          }}
        >
          相手のQRを読む
        </button>
      )}

      {tab === "register" && <RegisterTab />}
      {tab === "qr" && <QrTab />}
      {tab === "overlap" && <OverlapTab />}

      {isScanning && <QrScanner onRead={handleRead} onClose={() => setIsScanning(false)} />}
    </div>
  );
}

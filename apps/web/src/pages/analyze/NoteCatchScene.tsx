import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import styles from "./NoteCatchScene.module.css";

/** 降ってくる記号。音符をキャッチするとマイクが大きくなり、休符をキャッチすると小さくなる */
type SymbolKind =
  | "quarterNote"
  | "eighthNote"
  | "sixteenthNote"
  | "quarterRest"
  | "eighthRest"
  | "sixteenthRest";

type Drop = {
  id: number;
  kind: SymbolKind;
  /** 落ちる位置（横） */
  x: number;
  /** マイクの頭の高さ。ここまで落ちたらキャッチできたか判定する */
  catchY: number;
  /** キャッチできなかったときに落ちきる位置 */
  endY: number;
  /** catchY まで落ちる時間（ms） */
  duration: number;
};
/** マイクが向かう先。落ちてくる順に並ぶ */
type Target = { id: number; x: number; landAt: number };

/** キャッチしたときのマイクの大きさの変化（長い音符ほど大きくなり、長い休符ほど小さくなる） */
const EFFECT: Record<SymbolKind, number> = {
  quarterNote: 0.08,
  eighthNote: 0.05,
  sixteenthNote: 0.03,
  quarterRest: -0.12,
  eighthRest: -0.08,
  sixteenthRest: -0.05,
};
/** 同じ種類（音符どうし・休符どうし）の中での出やすさ */
const BASE_WEIGHT: Record<SymbolKind, number> = {
  quarterNote: 0.3,
  eighthNote: 0.4,
  sixteenthNote: 0.3,
  quarterRest: 0.3,
  eighthRest: 0.4,
  sixteenthRest: 0.3,
};
const KINDS = Object.keys(EFFECT) as SymbolKind[];
const isRest = (kind: SymbolKind) => EFFECT[kind] < 0;

// マイクの大きさの範囲（倍率）。この中に収まるように音符と休符を出す
const MIN_SCALE = 1;
const MAX_SCALE = 1.6;

const MIC_WIDTH = 30; // マイクのイラストの最初の大きさ（px）
const MIC_HEIGHT = 48;
const SYMBOL_WIDTH = 18;
const SYMBOL_HEIGHT = 28;
const EDGE = 20; // 左右の端から離す距離
const SPAWN_MIN_MS = 400;
const SPAWN_MAX_MS = 850;
const FALL_SPEED = 130; // 落ちる速さ（px/秒）。全部同じ速さなので、出てきた順に落ちてくる
const MIC_SPEED = 320; // マイクが左右に動く速さ（px/秒）

/**
 * 雨の流れ。ずっと同じ割合で降ると大きさが平均のあたりで落ち着いてしまうので、ときどき偏らせる。
 * - balanced：ふつう。マイクが大きいほど休符が出やすい
 * - noteRush：休符がほとんど降らない。マイクが上限近くまで大きくなったら終わる
 * - restRush：休符ばかり降る。マイクが最初の大きさ近くまで小さくなったら終わる
 */
type RainMode = { type: "balanced" | "noteRush" | "restRush"; remaining: number };

const RUSH_MAX_DROPS = 25; // ラッシュが長引きすぎないための上限

/** 次の流れを選ぶ。level はマイクの大きさ（0＝最小〜1＝最大）。小さいときは音符ラッシュ、大きいときは休符ラッシュが選ばれやすい */
function nextMode(level: number): RainMode {
  const weights: [RainMode["type"], number][] = [
    ["balanced", 0.4],
    ["noteRush", 0.6 * (1 - level)],
    ["restRush", 0.6 * level],
  ];
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  let r = Math.random() * total;
  let type: RainMode["type"] = "balanced";
  for (const [candidate, weight] of weights) {
    if ((r -= weight) < 0) {
      type = candidate;
      break;
    }
  }
  const remaining = type === "balanced" ? 6 + Math.floor(Math.random() * 9) : RUSH_MAX_DROPS;
  return { type, remaining };
}

/** 流れに合わせた、休符の出やすさ（0〜1） */
function restChanceFor(mode: RainMode, level: number): number {
  switch (mode.type) {
    case "noteRush":
      return 0.03;
    case "restRush":
      return 0.95;
    case "balanced":
      return Math.min(0.85, Math.max(0, (level - 0.25) / 0.75));
  }
}

/**
 * 次に降らせる記号を選ぶ。projected は、いま落ちている記号を全部キャッチしたときのマイクの倍率。
 * restChance の割合で休符を選び、範囲を超えてしまう記号は出さない。
 */
function pickKind(projected: number, restChance: number): SymbolKind {
  const candidates = KINDS.filter((kind) => {
    const next = projected + EFFECT[kind];
    return next >= MIN_SCALE - 1e-9 && next <= MAX_SCALE + 1e-9;
  });
  const weighted = candidates.map(
    (kind) => [kind, BASE_WEIGHT[kind] * (isRest(kind) ? restChance : 1 - restChance)] as const,
  );
  const total = weighted.reduce((sum, [, weight]) => sum + weight, 0);
  // 出せる記号の重みがすべて 0 のときは、出せる中から均等に選ぶ
  if (total === 0) {
    const pool = candidates.length > 0 ? candidates : (["sixteenthRest"] as SymbolKind[]);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  let r = Math.random() * total;
  for (const [kind, weight] of weighted) {
    if ((r -= weight) < 0) return kind;
  }
  return weighted[weighted.length - 1][0];
}

/**
 * 動画の処理を待つ間のミニアニメーション。
 * 音符と休符がまっすぐ落ちてきて、下のマイクが左右に動いて受け止める。
 * 音符をキャッチするとマイクが大きくなり、休符をキャッチすると小さくなる。
 * ときどき休符がしばらく降らない・休符ばかり降るといった偏りがあり、大きさが大きく変わる。
 */
export function NoteCatchScene() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const micMoverRef = useRef<HTMLDivElement>(null);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [scale, setScale] = useState(MIN_SCALE);

  // アニメーションのループの中で使う値（毎フレーム変わるので state にしない）
  const scaleRef = useRef(MIN_SCALE);
  /** いま落ちている記号を全部キャッチしたときの倍率。次に出す記号を選ぶのに使う */
  const projectedRef = useRef(MIN_SCALE);
  /** 雨の流れ。最初は音符ラッシュで、マイクが大きくなっていくところから始める */
  const modeRef = useRef<RainMode>({ type: "noteRush", remaining: RUSH_MAX_DROPS });
  const micXRef = useRef<number | null>(null);
  const targetsRef = useRef<Target[]>([]);

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  // 記号を出す
  useEffect(() => {
    // 「動きを減らす」設定の人には降らせない
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let nextId = 0;
    let timer = 0;
    const spawn = () => {
      const scene = sceneRef.current;
      if (scene) {
        const width = scene.clientWidth;
        const height = scene.clientHeight;
        const now = performance.now();
        const catchY = height - MIC_HEIGHT * scaleRef.current * 0.95;
        // 記号の下端が画面の上端（y=0）から catchY まで落ちる時間
        const duration = (catchY / FALL_SPEED) * 1000;
        const landAt = now + duration;

        // ひとつ前の記号を受け止めたあと、マイクが間に合う範囲から落とす位置を選ぶ
        const previous = targetsRef.current.at(-1) ?? {
          x: micXRef.current ?? width / 2,
          landAt: now,
        };
        const reach = (MIC_SPEED * (landAt - previous.landAt) * 0.85) / 1000;
        const min = Math.max(EDGE, previous.x - reach);
        const max = Math.min(width - EDGE, previous.x + reach);
        const x = min + Math.random() * Math.max(max - min, 0);

        // 流れが終わったら、次の流れを選ぶ
        const level = (projectedRef.current - MIN_SCALE) / (MAX_SCALE - MIN_SCALE);
        const mode = modeRef.current;
        if (
          mode.remaining <= 0 ||
          (mode.type === "noteRush" && level >= 0.95) ||
          (mode.type === "restRush" && level <= 0.05)
        ) {
          modeRef.current = nextMode(level);
        }
        modeRef.current.remaining -= 1;

        const kind = pickKind(projectedRef.current, restChanceFor(modeRef.current, level));
        projectedRef.current += EFFECT[kind];

        const id = nextId++;
        targetsRef.current.push({ id, x, landAt });
        setDrops((prev) => [
          ...prev,
          { id, kind, x, catchY, endY: height + SYMBOL_HEIGHT, duration },
        ]);
      }
      timer = window.setTimeout(
        spawn,
        SPAWN_MIN_MS + Math.random() * (SPAWN_MAX_MS - SPAWN_MIN_MS),
      );
    };
    spawn();
    return () => window.clearTimeout(timer);
  }, []);

  // マイクを、次に落ちてくる記号の真下へ動かす
  useEffect(() => {
    let frameId = 0;
    let lastTime = performance.now();
    const loop = (time: number) => {
      const scene = sceneRef.current;
      const mover = micMoverRef.current;
      if (scene && mover) {
        const dt = (time - lastTime) / 1000;
        const width = scene.clientWidth;
        if (micXRef.current === null) micXRef.current = width / 2;

        // もう落ちきった記号は目標から外す
        const now = performance.now();
        targetsRef.current = targetsRef.current.filter((t) => t.landAt > now - 100);
        const goal = targetsRef.current[0]?.x ?? micXRef.current;

        const diff = goal - micXRef.current;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), MIC_SPEED * dt);
        micXRef.current += step;
        // 動いている向きに少し傾ける
        const tilt = dt > 0 ? (step / (MIC_SPEED * dt)) * 10 : 0;
        mover.style.transform = `translateX(${micXRef.current - MIC_WIDTH / 2}px) rotate(${tilt}deg)`;
      }
      lastTime = time;
      frameId = requestAnimationFrame(loop);
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, []);

  /** 記号がマイクの頭の高さまで落ちたとき。キャッチできたら true */
  const handleReachMic = useCallback((drop: Drop) => {
    targetsRef.current = targetsRef.current.filter((t) => t.id !== drop.id);
    const micX = micXRef.current ?? drop.x;
    const catchRadius = (MIC_WIDTH * scaleRef.current) / 2 + SYMBOL_WIDTH / 2;
    const caught = Math.abs(drop.x - micX) <= catchRadius;
    if (caught) {
      setScale((current) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, current + EFFECT[drop.kind])));
    } else {
      // 取りこぼした分は、見込みの倍率から外す
      projectedRef.current -= EFFECT[drop.kind];
    }
    return caught;
  }, []);

  const handleGone = useCallback((drop: Drop) => {
    setDrops((prev) => prev.filter((d) => d.id !== drop.id));
  }, []);

  return (
    <div ref={sceneRef} className={styles.scene} aria-hidden="true">
      {drops.map((drop) => (
        <FallingSymbol key={drop.id} drop={drop} onReachMic={handleReachMic} onGone={handleGone} />
      ))}
      <div ref={micMoverRef} className={styles.micMover}>
        <svg
          className={styles.mic}
          style={{ "--scale": scale } as CSSProperties}
          viewBox="0 0 80 128"
          width={MIC_WIDTH}
          height={MIC_HEIGHT}
        >
          {/* マイクエリアと同じロゴの形。丸い背景はつけず、薄紫一色で描く */}
          <rect x="22" y="0" width="36" height="88" rx="18" className={styles.micFill} />
          <path
            d="M6 58V64C6 82.778 21.222 98 40 98C58.778 98 74 82.778 74 64V58"
            className={styles.micStroke}
            strokeWidth="8"
            fill="none"
          />
          <path d="M40 98V128" className={styles.micStroke} strokeWidth="8" />
        </svg>
      </div>
    </div>
  );
}

type FallingSymbolProps = {
  drop: Drop;
  onReachMic: (drop: Drop) => boolean;
  onGone: (drop: Drop) => void;
};

function FallingSymbol({ drop, onReachMic, onGone }: FallingSymbolProps) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const left = drop.x - SYMBOL_WIDTH / 2;
    const at = (y: number) => `translate(${left}px, ${y - SYMBOL_HEIGHT}px)`;

    // まっすぐ真下に、マイクの頭の高さまで落ちる
    let current = el.animate(
      [
        { transform: at(0), opacity: 0 },
        { transform: at(SYMBOL_HEIGHT), opacity: 1, offset: 0.08 },
        { transform: at(drop.catchY), opacity: 1 },
      ],
      { duration: drop.duration, easing: "linear", fill: "forwards" },
    );

    current.onfinish = () => {
      if (onReachMic(drop)) {
        // キャッチ：マイクに吸い込まれるように小さくなって消える
        current = el.animate(
          [
            { transform: `${at(drop.catchY)} scale(1)`, opacity: 1 },
            { transform: `${at(drop.catchY + 8)} scale(0)`, opacity: 0 },
          ],
          { duration: 150, easing: "ease-in", fill: "forwards" },
        );
      } else {
        // 取りこぼし：そのまま下まで落ちて消える
        const rest = ((drop.endY - drop.catchY) / FALL_SPEED) * 1000;
        current = el.animate(
          [
            { transform: at(drop.catchY), opacity: 1 },
            { transform: at(drop.endY), opacity: 0 },
          ],
          { duration: rest, easing: "linear", fill: "forwards" },
        );
      }
      current.onfinish = () => onGone(drop);
    };
    return () => current.cancel();
  }, [drop, onReachMic, onGone]);

  return (
    <svg
      ref={ref}
      className={`${styles.symbol} ${isRest(drop.kind) ? styles.rest : styles[drop.kind]}`}
      viewBox="0 0 18 28"
      width={SYMBOL_WIDTH}
      height={SYMBOL_HEIGHT}
    >
      <SymbolShape kind={drop.kind} />
    </svg>
  );
}

/** 音符・休符の形（18×28） */
function SymbolShape({ kind }: { kind: SymbolKind }) {
  switch (kind) {
    case "quarterNote":
    case "eighthNote":
    case "sixteenthNote":
      return (
        <>
          <ellipse
            cx="6"
            cy="23"
            rx="5.2"
            ry="3.8"
            transform="rotate(-20 6 23)"
            fill="currentColor"
          />
          <rect x="10" y="3" width="1.6" height="20" fill="currentColor" />
          {kind !== "quarterNote" && (
            <path d="M11.6 3C12 7 16.5 8 15 13C15.5 9 12.5 8 11.6 6.5Z" fill="currentColor" />
          )}
          {kind === "sixteenthNote" && (
            <path d="M11.6 8C12 12 16.5 13 15 18C15.5 14 12.5 13 11.6 11.5Z" fill="currentColor" />
          )}
        </>
      );
    case "quarterRest":
      // 四分休符：稲妻のようなジグザグと、下の小さなかぎ
      return (
        <path
          d="M7 3L11.5 8.5L7.5 13L11.5 17.5C8 16.5 6.5 19.5 9.5 24"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      );
    case "eighthRest":
      // 八分休符：点ひとつと、斜めの棒
      return (
        <>
          <circle cx="6.5" cy="9" r="2.6" fill="currentColor" />
          <path
            d="M6.5 11.5Q10 12.5 12.5 8L8 24"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
    case "sixteenthRest":
      // 十六分休符：点ふたつと、斜めの棒
      return (
        <>
          <circle cx="7" cy="7" r="2.4" fill="currentColor" />
          <circle cx="5" cy="14" r="2.4" fill="currentColor" />
          <path
            d="M7 9.4Q10.5 10 13 5.5L8 25M5 16.4Q8.5 17 11 12.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
  }
}

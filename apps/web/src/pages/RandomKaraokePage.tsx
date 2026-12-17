import { useCallback, useState } from "react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import {
  BaseAndTray,
  DRUM_LEFT,
  DRUM_SIZE,
  DRUM_TOP,
  Drum,
  Stand,
} from "../components/random-karaoke/GachaMachine";
import { TOPICS } from "../components/random-karaoke/topics";
import "./RandomKaraokePage.css";

/* ---- Timeline values copied from Figma motion data ---- */
// Scene 1 (node 46:29), 2s
const SPIN_DURATION = 2;
const DRUM_ROTATE = { rotate: [0, 360, 360] };
const DRUM_TRANSITION: Transition = {
  duration: SPIN_DURATION,
  times: [0, 0.6986, 1],
  ease: [[0.5, 0, 0.5, 1], "linear"],
};

const BALL_BASE = { left: 246, top: 323, size: 15 }; // 233+13, 143+180
const BALL_TIMES = [0, 0.212, 0.5516, 0.8146, 1];
const BALL_SPIN = {
  x: [-7, -7, 0, 37.582, 37.582],
  y: [-14, -14, 7, 105.051, 105.051],
};
const BALL_REST = { x: 37.582, y: 105.051 };

// Scene 2 (node 61:256), 2s. Ball grows to 351px centred around (194.5, 348.5).
const REVEAL_DURATION = 2;
const BALL_REVEAL_SIZE = 351;
const BALL_REVEAL_TO = { x: 19 - BALL_BASE.left, y: 173 - BALL_BASE.top };
const TEXT_REVEAL = { opacity: [0, 0, 1, 1] };
const TEXT_TRANSITION: Transition = {
  duration: REVEAL_DURATION,
  times: [0, 0.3042, 0.4212, 1],
  ease: ["linear", [0.5, 0, 0.5, 1], "linear"],
};

type Phase = "spin" | "reveal";

const pick = () => Math.floor(Math.random() * TOPICS.length);

export function RandomKaraokePage() {
  const reduce = useReducedMotion();
  const [run, setRun] = useState(0);
  const [topicIndex, setTopicIndex] = useState(pick);
  const [phase, setPhase] = useState<Phase>(reduce ? "reveal" : "spin");
  const topic = TOPICS[topicIndex];

  const replay = useCallback(() => {
    setTopicIndex(pick());
    setPhase(reduce ? "reveal" : "spin");
    setRun((n) => n + 1);
  }, [reduce]);

  const revealed = phase === "reveal";

  return (
    <div className="random-karaoke-viewport">
      <main className="stage" key={run}>
        <header className="app-bar">ハモカラ</header>
        <h1 className="title">ランダムカラオケ</h1>
        <p className="subtitle">ランダムなお題で歌おう</p>

        <button
          type="button"
          className="machine"
          onClick={replay}
          aria-label="もう一度ガラポンを回す"
        >
          <Stand />

          <motion.div
            className="ball"
            style={{
              left: BALL_BASE.left,
              top: BALL_BASE.top,
              width: BALL_BASE.size,
              height: BALL_BASE.size,
              background: topic.color,
              zIndex: revealed ? 2 : 0,
            }}
            initial={
              revealed
                ? { ...BALL_REST, width: BALL_BASE.size, height: BALL_BASE.size }
                : { x: BALL_SPIN.x[0], y: BALL_SPIN.y[0] }
            }
            animate={
              revealed
                ? reduce
                  ? { ...BALL_REVEAL_TO, width: BALL_REVEAL_SIZE, height: BALL_REVEAL_SIZE }
                  : {
                      x: [BALL_REST.x, BALL_REVEAL_TO.x, BALL_REVEAL_TO.x],
                      y: [BALL_REST.y, BALL_REVEAL_TO.y, BALL_REVEAL_TO.y],
                      width: [BALL_BASE.size, BALL_REVEAL_SIZE, BALL_REVEAL_SIZE],
                      height: [BALL_BASE.size, BALL_REVEAL_SIZE, BALL_REVEAL_SIZE],
                    }
                : BALL_SPIN
            }
            transition={
              revealed
                ? { duration: REVEAL_DURATION, times: [0, 0.3042, 1], ease: "linear" }
                : { duration: SPIN_DURATION, times: BALL_TIMES, ease: "linear" }
            }
          />

          <motion.div
            className="drum"
            style={{
              left: DRUM_LEFT,
              top: DRUM_TOP,
              width: DRUM_SIZE,
              height: DRUM_SIZE,
              zIndex: 1,
            }}
            initial={{ rotate: 0 }}
            animate={revealed || reduce ? { rotate: 0 } : DRUM_ROTATE}
            transition={revealed || reduce ? { duration: 0 } : DRUM_TRANSITION}
            onAnimationComplete={() => {
              if (!revealed) setPhase("reveal");
            }}
          >
            <Drum />
          </motion.div>

          <BaseAndTray />

          <motion.p
            className="result"
            aria-live="polite"
            initial={{ opacity: 0 }}
            animate={revealed ? (reduce ? { opacity: 1 } : TEXT_REVEAL) : { opacity: 0 }}
            transition={revealed && !reduce ? TEXT_TRANSITION : { duration: 0 }}
          >
            {topic.label}
          </motion.p>
        </button>

        <ul className="topics">
          {TOPICS.map((t) => (
            <li key={t.id}>
              <span className="dot" style={{ background: t.color }} />
              {t.label}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

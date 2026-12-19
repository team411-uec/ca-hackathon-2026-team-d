import { useCallback, useState } from "react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { Breadcrumbs } from "../components/layout/Breadcrumbs";
import { Header } from "../components/layout/Header";
import {
  BaseAndTray,
  DRUM_LEFT,
  DRUM_SIZE,
  DRUM_TOP,
  Drum,
  Stand,
} from "../components/random-karaoke/GachaMachine";
import { TOPICS } from "../components/random-karaoke/topics";
import { TopicsEditView } from "../components/random-karaoke/TopicsEditView";
import styles from "./RandomKaraokePage.module.css";

/* ---- Timeline values copied from Figma motion data ---- */
// Scene 1 (node 46:29), 2s originally; 2 rotations at 1.3x speed => 40/13 s
const SPIN_DURATION = 40 / 13;
const DRUM_ROTATE = { rotate: [0, 720, 720] };
const DRUM_TRANSITION: Transition = {
  duration: SPIN_DURATION,
  times: [0, 0.6986, 1],
  ease: [[0.5, 0, 0.5, 1], "linear"],
};

const BALL_BASE = { left: 246, top: 353, size: 15 }; // 233+13, 173+180
const BALL_TIMES = [0, 0.212, 0.5516, 0.8146, 1];
const BALL_SPIN = {
  x: [-7, -7, 0, 37.582, 37.582],
  y: [-14, -14, 7, 105.051, 105.051],
};
const BALL_REST = { x: 37.582, y: 105.051 };

// Scene 2 (node 61:256), 2s. Ball grows to 351px centred around (194.5, 378.5).
const REVEAL_DURATION = 2;
const BALL_DURATION = 2;
const BALL_EMERGE_AT = 0.76; // 球が六角形の外に出始める時間の割合(目測)
const DRUM_STOP = SPIN_DURATION * 0.6986; // ドラムが回り終わる時刻(約2.15秒)
const EMERGE_LEAD = 0.1; // 回り終わる何秒前に球を出すか
const BALL_DELAY = Math.max(0, DRUM_STOP - EMERGE_LEAD - BALL_DURATION * BALL_EMERGE_AT); // 約0.33秒
const BALL_REVEAL_SIZE = 351 * 0.95;
const BALL_REVEAL_CENTER = { x: 194.5, y: 378.5 };
const BALL_REVEAL_TO = {
  x: BALL_REVEAL_CENTER.x - BALL_REVEAL_SIZE / 2 - BALL_BASE.left,
  y: BALL_REVEAL_CENTER.y - BALL_REVEAL_SIZE / 2 - BALL_BASE.top,
};
const TEXT_REVEAL = { opacity: [0, 0, 1, 1] };
const TEXT_TRANSITION: Transition = {
  duration: REVEAL_DURATION,
  times: [0, 0.3042, 0.4212, 1],
  ease: ["linear", [0.5, 0, 0.5, 1], "linear"],
};

// iPhone では、画面に触るまでアニメーションが始まらないことがある。
// onUpdate を渡すと motion がブラウザ任せ(WAAPI)にせず 1 コマずつ描くので、それを避けられる
const drawEveryFrame = () => {};

type Phase = "idle" | "spin" | "reveal";

const pick = (length: number) => Math.floor(Math.random() * length);

export function RandomKaraokePage() {
  const reduce = useReducedMotion();
  const [run, setRun] = useState(0);
  const [topicIndex, setTopicIndex] = useState(() => pick(TOPICS.length));
  const [phase, setPhase] = useState<Phase>(reduce ? "reveal" : "idle");
  const [view, setView] = useState<"machine" | "topics">("machine");
  const [topics, setTopics] = useState([...TOPICS]);
  const topic = topics[topicIndex];

  const replay = useCallback(() => {
    setTopicIndex(pick(topics.length));
    setView("machine");
    setPhase(reduce ? "reveal" : "spin");
    setRun((n) => n + 1);
  }, [reduce, topics.length]);

  const spinning = phase === "spin";
  const revealed = phase === "reveal";

  return (
    <>
      <Header />
      <Breadcrumbs />
      <div className={styles.viewport}>
        <main className={styles.stage} key={run}>
          <h1 className={styles.title}>ランダムカラオケ</h1>
          <p className={styles.subtitle}>ランダムなお題で歌おう</p>

          {view === "machine" && (
            <div className={styles.buttonRow}>
              <button
                type="button"
                className={styles.drawButton}
                onClick={replay}
                disabled={spinning}
              >
                お題を決める
              </button>
              <button
                type="button"
                className={styles.editButton}
                onClick={() => setView("topics")}
                disabled={spinning}
              >
                お題を変更
              </button>
            </div>
          )}

          {view === "machine" && (
            <>
              <div className={styles.machine} aria-label="ガラポン">
                <Stand />

                <motion.div
                  className={styles.ball}
                  onUpdate={drawEveryFrame}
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
                      : spinning
                        ? BALL_SPIN
                        : { x: BALL_SPIN.x[0], y: BALL_SPIN.y[0] }
                  }
                  transition={
                    revealed
                      ? { duration: REVEAL_DURATION, times: [0, 0.3042, 1], ease: "linear" }
                      : {
                          duration: BALL_DURATION,
                          delay: BALL_DELAY,
                          times: BALL_TIMES,
                          ease: "linear",
                        }
                  }
                />

                <motion.div
                  className={styles.drum}
                  onUpdate={drawEveryFrame}
                  style={{
                    left: DRUM_LEFT,
                    top: DRUM_TOP,
                    width: DRUM_SIZE,
                    height: DRUM_SIZE,
                    zIndex: 1,
                  }}
                  initial={{ rotate: 0 }}
                  animate={spinning && !reduce ? DRUM_ROTATE : { rotate: 0 }}
                  transition={spinning && !reduce ? DRUM_TRANSITION : { duration: 0 }}
                  onAnimationComplete={() => {
                    if (phase === "spin") setPhase("reveal");
                  }}
                >
                  <Drum />
                </motion.div>

                <BaseAndTray />

                <motion.p
                  className={styles.result}
                  onUpdate={drawEveryFrame}
                  aria-live="polite"
                  initial={{ opacity: 0 }}
                  animate={revealed ? (reduce ? { opacity: 1 } : TEXT_REVEAL) : { opacity: 0 }}
                  transition={revealed && !reduce ? TEXT_TRANSITION : { duration: 0 }}
                >
                  {topic.label}
                </motion.p>
              </div>

              <ul className={styles.topics}>
                {topics.map((t) => (
                  <li key={t.id} className={styles.topicItem}>
                    <span className={styles.dot} style={{ background: t.color }} />
                    {t.label}
                  </li>
                ))}
              </ul>
            </>
          )}

          {view === "topics" && (
            <TopicsEditView
              topics={topics}
              setTopics={setTopics}
              onBack={() => setView("machine")}
            />
          )}
        </main>
      </div>
    </>
  );
}

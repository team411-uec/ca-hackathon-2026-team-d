import type { Topic } from "./topics";
import styles from "./TopicsEditView.module.css";

interface TopicsEditViewProps {
  topics: Topic[];
  setTopics: (topics: Topic[]) => void;
  onBack: () => void;
}

export function TopicsEditView({ topics, setTopics, onBack }: TopicsEditViewProps) {
  const updateTopic = (index: number, label: string) => {
    const next = topics.map((t, i) => (i === index ? { ...t, label } : t));
    setTopics(next);
  };

  return (
    <div className={styles.view}>
      <h2 className={styles.title}>お題一覧を編集</h2>
      <ul className={styles.list}>
        {topics.map((topic, index) => (
          <li key={topic.id} className={styles.item}>
            <span className={styles.dot} style={{ background: topic.color }} />
            <input
              className={styles.input}
              type="text"
              value={topic.label}
              onChange={(e) => updateTopic(index, e.target.value)}
            />
          </li>
        ))}
      </ul>
      <button type="button" className={styles.backButton} onClick={onBack}>
        戻る
      </button>
    </div>
  );
}

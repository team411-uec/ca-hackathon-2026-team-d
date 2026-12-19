import { useState } from "react";
import { searchSongs } from "../../lib/itunes";
import { MAX_SONGS } from "../../lib/matchCode";
import { songKey, type SongInfo } from "../../lib/matchSongs";
import {
  addSong,
  removeSong,
  toggleSong,
  useMySongs,
  type Mark,
  type MySong,
} from "../../stores/mySongs";
import styles from "./MatchPage.module.css";
import { RemoveButton } from "./RemoveButton";
import { sortByMark } from "./sortByMark";

type SortKey = "added" | Mark;

const SORTS: { key: SortKey; label: string }[] = [
  { key: "added", label: "追加順" },
  { key: "sing", label: "歌える" },
  { key: "like", label: "好き" },
];

export function RegisterTab() {
  const { songs } = useMySongs();
  const [sortKey, setSortKey] = useState<SortKey>("added");
  const [term, setTerm] = useState("");
  // null: まだ検索していない
  const [results, setResults] = useState<SongInfo[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearResults = () => {
    setResults(null);
    setError(null);
  };

  const handleSearch = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    const query = term.trim();
    if (!query || isLoading) return;
    setIsLoading(true);
    clearResults();
    try {
      setResults(await searchSongs(query));
    } catch {
      setError("検索できませんでした。少し待ってからもう一度検索してください");
    } finally {
      setIsLoading(false);
    }
  };

  const songsByKey = new Map(songs.map((song) => [songKey(song), song]));
  const isFull = songs.length >= MAX_SONGS;
  const isEmpty = results?.length === 0;

  return (
    <>
      <form className={styles.searchRow} onSubmit={handleSearch}>
        <input
          type="search"
          enterKeyHint="search"
          className={styles.input}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="曲名・アーティスト名"
          aria-label="曲を検索"
        />
        <button type="submit" className={styles.smallButton} disabled={isLoading || !term.trim()}>
          検索
        </button>
      </form>

      {isLoading && <p className={styles.note}>検索中…</p>}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {isEmpty && <p className={styles.note}>見つかりませんでした</p>}
      {results && !isEmpty && isFull && (
        <p className={styles.error}>
          登録できるのは{MAX_SONGS}曲までです。追加するには登録済みのものを消してください
        </p>
      )}

      {results && !isEmpty && (
        <section className={styles.results} aria-label="検索結果">
          <ul className={styles.list}>
            {results.map((song) => {
              // 版違いを登録済みのこともあるので、番号ではなく曲として同じかで探す
              const added = songsByKey.get(songKey(song));
              return (
                <li key={song.id}>
                  <div className={styles.row}>
                    <img
                      src={song.artwork}
                      alt=""
                      width="48"
                      height="48"
                      className={styles.artwork}
                    />
                    <RowText title={song.title} artist={song.artist} />
                    <AddButton
                      name={song.title}
                      isAdded={added !== undefined}
                      disabled={isFull}
                      onClick={() => addSong(song)}
                    />
                  </div>
                  <MarkButtons
                    name={song.title}
                    song={added}
                    disabled={!added && isFull}
                    onToggle={(mark) => (added ? toggleSong(added.id, mark) : addSong(song, mark))}
                  />
                </li>
              );
            })}
          </ul>
          <button type="button" className={styles.textButton} onClick={clearResults}>
            検索結果を閉じる
          </button>
        </section>
      )}

      <section>
        <h2 className={styles.heading}>
          知ってる曲（{songs.length}/{MAX_SONGS}）
        </h2>
        {songs.length === 0 && <p className={styles.note}>曲を検索して追加してください</p>}
        {songs.length >= 2 && (
          <div className={`${styles.segment} ${styles.sort}`} role="group" aria-label="並べ替え">
            {SORTS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className={styles.segmentButton}
                aria-pressed={sortKey === key}
                onClick={() => setSortKey(key)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <ul className={styles.list}>
          {(sortKey === "added" ? songs : sortByMark(songs, sortKey)).map((song) => (
            <li key={song.id}>
              <div className={styles.row}>
                <RowText title={song.title} artist={song.artist} />
                <RemoveButton label={`${song.title}を消す`} onClick={() => removeSong(song.id)} />
              </div>
              <MarkButtons
                name={song.title}
                song={song}
                onToggle={(mark) => toggleSong(song.id, mark)}
              />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function RowText({ title, artist }: { title: string; artist: string }) {
  return (
    <div className={styles.rowText}>
      <span className={styles.title}>{title}</span>
      <span className={styles.artist}>{artist}</span>
    </div>
  );
}

const MARKS: { mark: Mark; label: string }[] = [
  { mark: "sing", label: "歌える" },
  { mark: "like", label: "好き" },
];

type MarkButtonsProps = {
  name: string;
  /** まだ登録していない曲なら undefined */
  song: MySong | undefined;
  disabled?: boolean;
  onToggle: (mark: Mark) => void;
};

function MarkButtons({ name, song, disabled, onToggle }: MarkButtonsProps) {
  return (
    <div className={styles.marks} role="group" aria-label={`${name}の印`}>
      {MARKS.map(({ mark, label }) => (
        <button
          key={mark}
          type="button"
          className={`${styles.mark} ${styles[mark]}`}
          aria-pressed={song?.[mark] ?? false}
          disabled={disabled}
          onClick={() => onToggle(mark)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

type AddButtonProps = { name: string; isAdded: boolean; disabled: boolean; onClick: () => void };

function AddButton({ name, isAdded, disabled, onClick }: AddButtonProps) {
  return (
    <button
      type="button"
      className={styles.smallButton}
      disabled={isAdded || disabled}
      onClick={onClick}
      aria-label={isAdded ? `${name}は追加済み` : `${name}を追加`}
    >
      {isAdded ? "追加済み" : "追加"}
    </button>
  );
}

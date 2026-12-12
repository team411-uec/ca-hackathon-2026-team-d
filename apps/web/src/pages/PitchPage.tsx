import { Link, useNavigate } from "react-router";
import styles from "./PitchPage.module.css";
import { useState } from "react";
import searchIcon from "../assets/icons/searchIcon.svg";
import { SearchResultCard } from "../components/ui/SearchResultCard";
import { client, type SearchResult } from "../lib/api";

export function PitchPage() {
  const navigate = useNavigate();
  const [keyWord, setKeyWord] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setKeyWord(event.target.value);
  };

  const handleSearch = async () => {
    if (!keyWord.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await client.api.search.$get({ query: { q: keyWord } });
      if (res.ok) {
        const data = await res.json();
        setResults(data);
      } else {
        setError("検索に失敗しました");
      }
    } catch {
      setError("検索中にエラーが発生しました");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectResult = (result: SearchResult) => {
    navigate("/pitch/analyze", { state: { result } });
  };

  return (
    <div className={styles.page}>
      <div className={styles.searchTitle}>
        <h1>ピッチ出し</h1>
        <h2>歌いたい曲を検索</h2>
      </div>
      <div className={styles.searchRow}>
        <input
          type="text"
          value={keyWord}
          onChange={handleInputChange}
          className={styles.searchInput}
          placeholder="曲名・アーティスト名"
        />
        <button
          type="button"
          className={styles.searchButton}
          onClick={handleSearch}
          disabled={isLoading}
          aria-label="検索"
        >
          <img src={searchIcon} alt="" className={styles.searchIcon} />
        </button>
      </div>

      {isLoading && <p className={styles.loading}>検索中…</p>}

      {error && <p className={styles.error}>{error}</p>}

      {results.length > 0 && (
        <div className={styles.results}>
          {results.map((result) => (
            <SearchResultCard key={result.id} result={result} onSelect={handleSelectResult} />
          ))}
        </div>
      )}

      <Link to="/" className={styles.back}>
        トップへ戻る
      </Link>
    </div>
  );
}

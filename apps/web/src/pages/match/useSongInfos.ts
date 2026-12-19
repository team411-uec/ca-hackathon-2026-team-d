import { useEffect, useState } from "react";
import { lookupSongs } from "../../lib/itunes";
import type { SongInfo } from "../../lib/matchSongs";

type State = { key: string; infos: ReadonlyMap<number, SongInfo> | null };

/** 曲番号の一覧から曲名を調べる */
export function useSongInfos(ids: number[]) {
  const key = ids.join(",");
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    let ignore = false;
    lookupSongs(key ? key.split(",").map(Number) : [])
      .then((infos) => {
        if (!ignore) setState({ key, infos });
      })
      .catch(() => {
        if (!ignore) setState({ key, infos: null });
      });
    return () => {
      ignore = true;
    };
  }, [key, attempt]);

  // 番号の一覧が変わった直後は、前の一覧の結果を使わない
  const current = state?.key === key ? state : null;
  return {
    infos: current?.infos ?? null,
    isError: current !== null && current.infos === null,
    retry: () => {
      setState(null);
      setAttempt((count) => count + 1);
    },
  };
}

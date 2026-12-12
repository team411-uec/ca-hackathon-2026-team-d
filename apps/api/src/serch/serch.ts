export type SearchResult = {
  id: string;
  title: string;
  thumbnail: string;
};

export const getSearch = (q: string | undefined): SearchResult[] => {
  const query = q?.trim() ?? "";
  if (!query) return [];

  return [
    {
      id: "1",
      title: `${query} - 公式MV`,
      thumbnail: "https://placehold.co/320x180/D4C2DB/333?text=Official+MV",
    },
    {
      id: "2",
      title: `${query} - カラオケバージョン`,
      thumbnail: "https://placehold.co/320x180/efb05e/333?text=Karaoke",
    },
    {
      id: "3",
      title: `${query} - 歌ってみた`,
      thumbnail: "https://placehold.co/320x180/9ecfff/333?text=Cover",
    },
  ];
};

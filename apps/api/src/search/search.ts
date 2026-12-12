type YouTubeSearchResponse = {
  items: {
    id: {
      videoId?: string;
    };
    snippet: {
      title: string;
      channelTitle: string;
      thumbnails: {
        high: {
          url: string;
        };
      };
    };
  }[];
};

const decodeHtml = (text: string) =>
  text
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

export const getSearch = async (q: string | undefined) => {
  if (!q) return [];

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY is not set");

  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: "10",
    maxResults: "10",
    q: q,
    key: key,
  });

  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (res.ok === false) throw new Error(`YouTube API error: ${res.status} ${await res.text()}`);

  const data: YouTubeSearchResponse = await res.json();

  const videos = data.items
    .filter((item) => item.id.videoId)
    .slice(0, 5)
    .map((item) => ({
      id: item.id.videoId,
      title: decodeHtml(item.snippet.title),
      channel: decodeHtml(item.snippet.channelTitle),
      thumbnail: item.snippet.thumbnails.high.url,
    }));
  return videos;
};

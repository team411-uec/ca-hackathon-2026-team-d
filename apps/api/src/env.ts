import type { Context } from "hono";
import { env } from "hono/adapter";

export const getYoutubeApiKey = (c: Context): string => {
  const { YOUTUBE_API_KEY } = env<{ YOUTUBE_API_KEY?: string }>(c);
  if (!YOUTUBE_API_KEY) throw new Error("YOUTUBE_API_KEY is not set");
  return YOUTUBE_API_KEY;
};

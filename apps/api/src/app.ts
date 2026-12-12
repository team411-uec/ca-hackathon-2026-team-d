import { Hono } from "hono";
import { env } from "hono/adapter";
import { cors } from "hono/cors";
import { getMidi } from "./midi/midi.js";
import { getSearch } from "./search/search.js";

const app = new Hono()
  .basePath("/api")
  .use(
    cors({
      origin: (origin) =>
        origin === "https://ca-hackathon-2026-team-d-api.miozune.dev" ||
        /^http:\/\/localhost(:\d+)?$/.test(origin)
          ? origin
          : null,
    }),
  )
  .get("/hello", (c) => c.json({ message: "Hello Hono!" }))
  .get("/search", async (c) => {
    const query = c.req.query("q");
    const { YOUTUBE_API_KEY } = env<{ YOUTUBE_API_KEY?: string }>(c);
    const videos = await getSearch(query, YOUTUBE_API_KEY);
    return c.json(videos);
  })
  .get("/midi", (c) => {
    const query = c.req.query("id");
    const midi = getMidi(query);
    return c.text(midi);
  });

export type AppType = typeof app;
export default app;

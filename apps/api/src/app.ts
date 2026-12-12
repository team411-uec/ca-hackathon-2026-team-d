import { Hono } from "hono";
import { env } from "hono/adapter";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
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
    const id = c.req.query("id");
    if (!id || !/^[\w-]{11}$/.test(id)) return c.json({ error: "invalid id" }, 400);
    return streamSSE(
      c,
      async (stream) => {
        const ac = new AbortController();
        stream.onAbort(() => ac.abort()); // クライアント切断時にサブプロセスを止める
        const midi = await getMidi(
          id,
          (p) => {
            stream.writeSSE({ event: "progress", data: JSON.stringify(p) }).catch(() => {});
          },
          ac.signal,
        );
        await stream.writeSSE({ event: "done", data: JSON.stringify(midi) });
      },
      (e) => {
        if (e.name !== "AbortError") console.error(e);
      },
    );
  });

export type AppType = typeof app;
export type { Note } from "./midi/midi.js";
export default app;

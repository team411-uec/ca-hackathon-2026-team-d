import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { getYoutubeApiKey } from "./env.js";
import { getMidi } from "./midi/midi.js";
import { isAgeRestricted } from "./midi/youtube.js";
import { getSearch } from "./search/search.js";

const app = new Hono()
  .basePath("/api")
  .use(
    cors({
      origin: (origin) =>
        origin === "https://ca-hackathon-2026-team-d-api.miozune.dev" ||
        // Cloudflare Pages の本番（hamokara.pages.dev）とプレビュー（xxx.hamokara.pages.dev）
        /^https:\/\/([\w-]+\.)?hamokara\.pages\.dev$/.test(origin) ||
        /^http:\/\/localhost(:\d+)?$/.test(origin)
          ? origin
          : null,
    }),
  )
  .get("/hello", (c) => c.json({ message: "Hello Hono!" }))
  .get("/search", async (c) => {
    const query = c.req.query("q");
    const videos = await getSearch(query, getYoutubeApiKey(c));
    return c.json(videos);
  })
  .get("/midi", async (c) => {
    const id = c.req.query("id");
    if (!id || !/^[\w-]{11}$/.test(id)) return c.json({ error: "invalid id" }, 400);
    if (await isAgeRestricted(id, getYoutubeApiKey(c)))
      return c.json({ error: "age restricted" }, 403);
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

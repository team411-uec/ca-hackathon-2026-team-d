import { Hono } from "hono";
import { getMidi } from "./midi/midi.js";
import { getSearch, type SearchResult } from "./serch/serch.js";

const app = new Hono()
  .basePath("/api")
  .get("/hello", (c) => c.json({ message: "Hello Hono!" }))
  .get("/search", (c) => {
    const query = c.req.query("q");
    const videos = getSearch(query);
    return c.json(videos);
  })
  .get("/midi", (c) => {
    const query = c.req.query("id");
    const midi = getMidi(query);
    return c.text(midi);
  });

export type AppType = typeof app;
export type { SearchResult };
export default app;

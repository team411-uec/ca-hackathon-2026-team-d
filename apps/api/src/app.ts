import { Hono } from "hono";
import { getMidi } from "./midi/midi.js";
import { getSearch } from "./serch/serch.js";

const app = new Hono()
  .basePath("/api")
  .get("/hello", (c) => c.json({ message: "Hello Hono!" }))
  .get("/search", async (c) => {
    const query = c.req.query("q");
    const videos = getSearch(query);
    return c.text(videos);
  })
  .get("/midi", (c) => {
    const query = c.req.query("id");
    const midi = getMidi(query);
    return c.text(midi);
  });

export type AppType = typeof app;
export default app;

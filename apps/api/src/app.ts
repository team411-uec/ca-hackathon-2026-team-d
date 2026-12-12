import { Hono } from "hono";

const app = new Hono()
  .basePath("/api")
  .get("/hello", (c) => c.json({ message: "Hello Hono!" }))
  .get("/search", async (c) => {
    const query = c.req.query("q");
    return c.text(query || "");
  })
  .get("/midi", (c) => {
    const query = c.req.query("id");
    return c.text(query || "");
  });

export type AppType = typeof app;
export default app;

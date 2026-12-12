import { Hono } from "hono";

const app = new Hono().basePath("/api").get("/hello", (c) => c.json({ message: "Hello Hono!" }));

export type AppType = typeof app;
export default app;

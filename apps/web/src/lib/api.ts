import type { AppType } from "api";
import { hc, type InferResponseType } from "hono/client";

// 本番（Cloudflare Pages）ではビルド時の環境変数 VITE_API_URL の API を呼ぶ。
// 未設定のとき（pnpm dev）は "/" になり、vite.config.ts の proxy で localhost:3000 に転送される。
export const client = hc<AppType>(import.meta.env.VITE_API_URL || "/");

export type SearchResult = InferResponseType<typeof client.api.search.$get>[number];

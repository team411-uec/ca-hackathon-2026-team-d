import type { AppType } from "api";
import { hc, type InferResponseType } from "hono/client";

export const client = hc<AppType>("/");

export type SearchResult = InferResponseType<typeof client.api.search.$get>[number];

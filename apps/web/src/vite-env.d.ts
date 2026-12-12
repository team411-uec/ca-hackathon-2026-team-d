// ビルド時に埋め込まれる環境変数（VITE_ で始まるもの）の型
interface ImportMetaEnv {
  /** API の URL。例: https://ca-hackathon-2026-team-d-api.miozune.dev */
  readonly VITE_API_URL?: string;
}

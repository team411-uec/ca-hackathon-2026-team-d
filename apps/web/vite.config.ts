import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    server: {
      proxy: {
        "/api": {
          target: env.API_URL || "https://ca-hackathon-2026-team-d-api.miozune.dev",
          changeOrigin: true,
        },
      },
    },
  };
});

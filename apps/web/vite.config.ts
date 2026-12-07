import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, "");
  return {
    plugins: [react()],
    envDir: root,
    server: {
      strictPort: true,
      proxy: { "/api": "http://127.0.0.1:" + (env.API_PORT || "3001") },
    },
  };
});

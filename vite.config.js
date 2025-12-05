import { defineConfig } from "vite";
import { fileURLToPath } from "url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  root: ".",
  base: "./",
  build: {
    outDir: "dist",
  },
  resolve: {
    alias: {
      "@bridge": path.resolve(
        __dirname,
        "../arduino-bridge/src/client/services"
      ),
    },
  },
  server: {
    port: 5175,
    strictPort: true,
    open: "/index.html",
    fs: {
      allow: [".."],
    },
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});

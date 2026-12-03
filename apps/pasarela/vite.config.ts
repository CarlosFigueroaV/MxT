import { defineConfig } from "vitest/config";

// Rutas relativas: el build funciona en cualquier subcarpeta (GitHub Pages, Vercel, IPFS).
export default defineConfig({
  base: "./",
  server: { port: 5173, open: true },
  build: { target: "es2022", sourcemap: true },
  test: { environment: "node" },
});

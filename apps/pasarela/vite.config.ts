import { networkInterfaces } from "node:os";
import { defineConfig } from "vitest/config";

const PORT = 5173;

/** Primera IPv4 de la red local (Wi-Fi o hotspot), para que el QR abra en el celular. */
function lanUrl(): string {
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === "IPv4" && !net.internal) return `http://${net.address}:${PORT}/`;
    }
  }
  return "";
}

// Rutas relativas: el build funciona en cualquier subcarpeta (GitHub Pages, Vercel, IPFS).
export default defineConfig(({ command }) => ({
  base: "./",
  server: { port: PORT, host: true, open: true },
  build: { target: "es2022", sourcemap: true },
  define: { __LAN_URL__: JSON.stringify(command === "serve" ? lanUrl() : "") },
  test: { environment: "node" },
}));

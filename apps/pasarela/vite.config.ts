import { networkInterfaces } from "node:os";
import { defineConfig } from "vitest/config";

const PORT = 5173;

/** Primera IPv4 de la red local (Wi-Fi o hotspot), para que el QR abra en el celular. */
function lanHost(): string {
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === "IPv4" && !net.internal) return net.address;
    }
  }
  return "";
}

// Rutas relativas: el build funciona en cualquier subcarpeta (GitHub Pages, Vercel, IPFS).
export default defineConfig(({ command }) => ({
  base: "./",
  server: { port: PORT, host: true, open: true },
  build: { target: "es2022", sourcemap: true },
  define: { __LAN_HOST__: JSON.stringify(command === "serve" ? lanHost() : "") },
  test: {
    environment: "node",
    // `npm run test:coverage`: cobertura de todo el código de la app, no solo de lo que tiene pruebas.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/*.d.ts"],
      reporter: ["text", "text-summary", "html"],
      // Regla del repositorio: mínimo 80 %. Si baja, `npm run test:coverage` falla.
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
}));

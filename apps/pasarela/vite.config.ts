import { networkInterfaces } from "node:os";
import type { Plugin } from "vite";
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

/**
 * Política de seguridad de contenido (CSP). Solo scripts propios (nada de `eval` ni scripts en
 * línea) y solo se conecta a la red de pruebas de Stellar y a la fuente de la tasa. Los estilos
 * en línea se permiten porque las pantallas usan atributos `style`. GitHub Pages no deja poner
 * cabeceras, así que va como <meta>; por eso `frame-ancestors` no aplica (ver docs/SEGURIDAD.md).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src https://horizon-testnet.stellar.org https://soroban-testnet.stellar.org https://friendbot.stellar.org https://open.er-api.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Agrega la CSP al index.html del build. En desarrollo no, porque Vite usa su propio websocket. */
const contentSecurityPolicy = (): Plugin => ({
  name: "mxt-csp",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
});

// Rutas relativas: el build funciona en cualquier subcarpeta (GitHub Pages, Vercel, IPFS).
export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [contentSecurityPolicy()],
  server: { port: PORT, host: true, open: true },
  build: {
    target: "es2022",
    sourcemap: true,
    // El único archivo de más de 500 kB es la librería de Stellar (≈ 590 kB, 124 kB comprimido).
    // Ya no está en la portada: solo se descarga al abrir Donar, Recibir donaciones, el panel o
    // el comprobante (ver main.ts). Si otro archivo pasa de 600 kB, Vite vuelve a avisar.
    chunkSizeWarningLimit: 600,
  },
  define: { __LAN_HOST__: JSON.stringify(command === "serve" ? lanHost() : "") },
  test: {
    environment: "node",
    // Las pruebas de punta a punta (e2e/) las corre Playwright con `npm run test:e2e`.
    include: ["src/**/*.test.ts"],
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

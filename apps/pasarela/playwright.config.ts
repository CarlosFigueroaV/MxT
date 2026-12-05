import { defineConfig, devices } from "@playwright/test";

// Prueba de punta a punta contra la red de pruebas de Stellar (Friendbot, Horizon y Soroban RPC
// reales). Va aparte de `npm test` porque tarda alrededor de un minuto y depende de la red.
// Usa el Chrome instalado en la computadora: no hace falta `npx playwright install`.
export default defineConfig({
  testDir: "e2e",
  timeout: 240_000,
  expect: { timeout: 60_000 },
  reporter: "list",
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://localhost:4173/",
    channel: process.env.PW_CHANNEL ?? "chrome",
    trace: "retain-on-failure",
  },
  // Se prueba el build de producción, con su CSP, igual que lo que se publica.
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173/",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});

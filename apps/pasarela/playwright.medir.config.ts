import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Mediciones de rendimiento (T48): mismas opciones que las pruebas E2E, pero solo los archivos
// *.medir.ts y con un solo navegador a la vez, para que la CPU del equipo no se reparta.
export default defineConfig({ ...base, testMatch: "**/*.medir.ts", workers: 1 });

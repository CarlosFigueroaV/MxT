import type { DemoStep } from "../wallet/demo";

/** Lo que se le dice a la persona mientras se crea su cuenta de prueba. */
export const STEP_LABELS: Record<DemoStep, string> = {
  crear: "Creando tu cuenta de prueba…",
  fondear: "Recibiendo saldo de prueba (gratis)…",
  activar: "Activando dólares digitales…",
  listo: "Terminando…",
};

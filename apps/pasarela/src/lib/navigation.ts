// Qué pantallas de la app se han visitado en esta pestaña, para que "← Volver" regrese a la
// anterior en vez de mandar siempre a la portada. Solo vive en memoria: al recargar empieza vacío.
const MAX_SCREENS = 50;
let trail: string[] = [];

export function resetNavigation(): void {
  trail = [];
}

/** Se llama cada vez que se dibuja una pantalla. Volver a la anterior descuenta; ir a otra suma. */
export function trackNavigation(hash: string): void {
  const last = trail.length - 1;
  if (trail[last] === hash) return;
  trail = trail[last - 1] === hash ? trail.slice(0, -1) : [...trail, hash].slice(-MAX_SCREENS);
}

/** true si hay una pantalla anterior de la app a la que volver. */
export const canGoBack = (): boolean => trail.length > 1;

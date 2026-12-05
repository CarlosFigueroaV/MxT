const COLORS = ["#1E42D8", "#4C7DFF", "#0F9D58", "#FFB547", "#FF6B5B", "#06154D"];

/** Confeti de 2,5 s al terminar una donación. No se muestra con movimiento reducido. */
export function celebrate(): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 60; i++) {
    const piece = document.createElement("span");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = COLORS[i % COLORS.length];
    if (i % 3 === 0) piece.style.borderRadius = "50%"; // mezcla de papelitos y círculos
    piece.style.animationDelay = `${Math.random() * 0.6}s`;
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    layer.append(piece);
  }
  document.body.append(layer);
  window.setTimeout(() => layer.remove(), 2600);
}

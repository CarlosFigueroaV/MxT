// Hace aparecer los elementos al entrar en pantalla. Con `data-stagger` en un contenedor, sus
// hijos entran uno tras otro. Con movimiento reducido el CSS desactiva la animación y todo se ve.
const STEP_MS = 90;

export function revealOnScroll(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-stagger]").forEach((group) => {
    Array.from(group.children).forEach((child, i) => {
      child.setAttribute("data-reveal", "");
      (child as HTMLElement).style.setProperty("--d", `${i * STEP_MS}ms`);
    });
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
  );
  root.querySelectorAll("[data-reveal]").forEach((el) => observer.observe(el));
}

// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { h } from "./dom";
import { moneyRoute } from "./money-route";
import { renderSteps } from "./progress";

describe("pasos de la donación", () => {
  it("marca hechos, el actual y los que faltan", () => {
    const el = h("div");
    renderSteps(el, ["Crear cuenta", "Registrar", "Confirmado"], 1);
    const rows = [...el.querySelectorAll(".status-row")];
    expect(rows.map((r) => r.className)).toEqual(["status-row done", "status-row active", "status-row "]);
    expect(rows[0].textContent).toBe("✓Crear cuenta");
  });

  it("con current al final todos quedan hechos", () => {
    const el = h("div");
    renderSteps(el, ["Uno", "Dos"], 2);
    expect(el.querySelectorAll(".status-row.done")).toHaveLength(2);
  });
});

describe("ruta del dinero", () => {
  it("dice si Stellar convierte o va directo", () => {
    const route = moneyRoute("fundación Luz");
    route.set("XLM", "USDC");
    expect(route.el.textContent).toContain("Donas en lumens");
    expect(route.el.textContent).toContain("Stellar convierte");
    expect(route.el.textContent).toContain("fundación Luz recibe dólares digitales");
    expect(route.el.textContent).toContain("F");
    route.set("USDC", "USDC");
    expect(route.el.textContent).toContain("Directo por Stellar");
    expect(route.el.getAttribute("aria-label")).toContain("→");
  });
});

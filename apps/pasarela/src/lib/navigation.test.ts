import { beforeEach, describe, expect, it } from "vitest";
import { canGoBack, resetNavigation, trackNavigation } from "./navigation";

beforeEach(resetNavigation);

describe("seguimiento de las pantallas visitadas", () => {
  it("al entrar directo a una pantalla no hay a dónde volver dentro de la app", () => {
    trackNavigation("#/panel/T/C");
    expect(canGoBack()).toBe(false);
  });

  it("después de ir a otra pantalla sí se puede volver", () => {
    trackNavigation("#/mis-donaciones");
    trackNavigation("#/panel/T/C");
    expect(canGoBack()).toBe(true);
  });

  it("al volver a la pantalla anterior se descuenta, y en la primera ya no hay a dónde volver", () => {
    trackNavigation("#/mis-donaciones");
    trackNavigation("#/panel/T/C");
    trackNavigation("#/mis-donaciones"); // el navegador volvió
    expect(canGoBack()).toBe(false);
  });

  it("redibujar la misma pantalla no cuenta como avanzar", () => {
    trackNavigation("#/panel/T/C");
    trackNavigation("#/panel/T/C");
    expect(canGoBack()).toBe(false);
  });

  it("una cadena de tres pantallas se puede deshacer de a una", () => {
    trackNavigation("#/");
    trackNavigation("#/donar/x");
    trackNavigation("#/panel/T/C");
    expect(canGoBack()).toBe(true);
    trackNavigation("#/donar/x");
    expect(canGoBack()).toBe(true);
    trackNavigation("#/");
    expect(canGoBack()).toBe(false);
  });

  it("no crece sin límite", () => {
    for (let i = 0; i < 500; i++) trackNavigation(`#/recibo/${i}`);
    expect(canGoBack()).toBe(true);
  });
});

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetNavigation, trackNavigation } from "../lib/navigation";
import { backLink } from "./back-link";

beforeEach(resetNavigation);
afterEach(() => vi.restoreAllMocks());

describe("← Volver", () => {
  it("es un enlace a la portada que dice Volver", () => {
    const link = backLink();
    expect(link.textContent).toBe("← Volver");
    expect(link.getAttribute("href")).toBe("#/");
    // El lector de pantalla no lee la flecha.
    expect(link.querySelector("[aria-hidden=true]")!.textContent).toBe("← ");
  });

  it("si se llegó desde otra pantalla de la app, regresa a ella en vez de ir a la portada", () => {
    const back = vi.spyOn(history, "back").mockImplementation(() => undefined);
    trackNavigation("#/mis-donaciones");
    trackNavigation("#/panel/T/C");
    const link = backLink();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(back).toHaveBeenCalledOnce();
    expect(click.defaultPrevented).toBe(true);
  });

  it("si se entró directo por un enlace, va a la portada y no saca de la app", () => {
    const back = vi.spyOn(history, "back").mockImplementation(() => undefined);
    trackNavigation("#/panel/T/C");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    backLink().dispatchEvent(click);
    expect(back).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(false);
  });

  it("acepta clases extra para cada pantalla", () => {
    expect(backLink("campaign-back").className).toBe("muted campaign-back");
  });
});

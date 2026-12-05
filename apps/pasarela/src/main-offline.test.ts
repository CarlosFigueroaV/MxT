// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

// La pantalla no se puede descargar: sin conexión, o la página es de una versión ya reemplazada.
vi.mock("./pages/panel", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

describe("si una pantalla no se puede descargar", () => {
  it("lo explica y ofrece recargar", async () => {
    document.body.innerHTML = '<div id="app"></div>';
    location.hash = "#/panel/C/MxT-AB23CD";
    vi.stubGlobal("scrollTo", () => undefined);
    await import("./main");
    const app = document.getElementById("app")!;
    await vi.waitFor(() => expect(app.querySelector("h1")?.textContent).toBe("No pudimos cargar esta pantalla"));
    expect(app.querySelector("button")!.textContent).toBe("Recargar");
  });
});

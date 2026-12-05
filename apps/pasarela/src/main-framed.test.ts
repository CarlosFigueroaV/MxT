// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

const donar = vi.hoisted(() => vi.fn());
vi.mock("./pages/donar", () => ({ donar }));

describe("dentro de un iframe (clickjacking)", () => {
  it("no muestra ninguna pantalla y ofrece abrir la página completa", async () => {
    document.body.innerHTML = '<div id="app"></div>';
    location.hash = "#/donar/abc";
    vi.stubGlobal("top", {});
    await import("./main");
    const app = document.getElementById("app")!;
    expect(app.querySelector("h1")!.textContent).toBe("Abre Truway Pay en su propia pestaña");
    const open = app.querySelector("a")!;
    expect(open.getAttribute("target")).toBe("_top");
    expect(open.getAttribute("href")).toContain("#/donar/abc");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(donar).not.toHaveBeenCalled();
  });
});

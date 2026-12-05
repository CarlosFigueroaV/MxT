// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";

// Cada pantalla se reemplaza por un <main> con su nombre: aquí solo se prueba el enrutador.
const screen = (name: string) => (...args: string[]) => {
  const el = document.createElement("main");
  el.textContent = [name, ...args].join("|");
  return el;
};
const cobrar = vi.hoisted(() => ({ calls: 0 }));
vi.mock("./pages/cobrar", () => ({
  cobrar: () => {
    cobrar.calls++;
    return screen("cobrar")();
  },
}));
vi.mock("./pages/campana", () => ({ campana: screen("campana") }));
vi.mock("./pages/fundacion", () => ({ fundacion: screen("fundacion") }));
vi.mock("./pages/ingresar", () => ({ ingresar: screen("ingresar") }));
vi.mock("./pages/perfil", () => ({ perfil: screen("perfil") }));
vi.mock("./pages/codigo", () => ({ codigo: screen("codigo") }));
vi.mock("./pages/donar", () => ({ donar: screen("donar") }));
vi.mock("./pages/inicio", () => ({
  inicio: () => {
    const el = screen("inicio")();
    const como = document.createElement("section");
    como.id = "como";
    el.append(como);
    return el;
  },
}));
vi.mock("./pages/panel", () => ({ panel: screen("panel") }));
vi.mock("./pages/recibo", () => ({ recibo: screen("recibo") }));

const go = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  await new Promise((r) => setTimeout(r, 0));
};
const app = () => document.getElementById("app")!;

beforeAll(async () => {
  document.title = "Truway Pay";
  document.body.innerHTML = '<div id="app"></div>';
  vi.stubGlobal("scrollTo", () => undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Element.prototype.scrollIntoView = vi.fn();
  await import("./main");
});

describe("rutas por hash", () => {
  it("sin hash muestra la portada", () => {
    expect(app().textContent).toBe("inicio");
    expect(document.title).toBe("Truway Pay");
  });

  it("cada ruta abre su pantalla con sus datos y pone el título de la pestaña", async () => {
    await go("#/cobrar");
    expect(app().textContent).toBe("cobrar");
    expect(document.title).toBe("Recibir donaciones · Truway Pay");
    await go("#/campana/xyz");
    expect(app().textContent).toBe("campana|xyz");
    expect(document.title).toBe("Tu campaña · Truway Pay");
    await go("#/donar/abc");
    expect(app().textContent).toBe("donar|abc");
    await go("#/pagar/xyz");
    expect(app().textContent).toBe("donar|xyz");
    await go("#/panel/CTES/MxT-AB23CD/5000000");
    expect(app().textContent).toBe("panel|CTES|MxT-AB23CD|5000000");
    await go("#/ingresar");
    expect(app().textContent).toBe("ingresar|");
    expect(document.title).toBe("Entrar a tu fundación · Truway Pay");
    await go("#/ingresar/cobrar");
    expect(app().textContent).toBe("ingresar|cobrar");
    await go("#/perfil");
    expect(app().textContent).toBe("perfil");
    expect(document.title).toBe("Ya casi está · Truway Pay");
    await go("#/codigo");
    expect(app().textContent).toBe("codigo");
    expect(document.title).toBe("Código de acceso · Truway Pay");
    await go("#/fundacion");
    expect(app().textContent).toBe("fundacion");
    expect(document.title).toBe("Mi fundación · Truway Pay");
    await go("#/recibo/h1");
    expect(app().textContent).toBe("recibo|h1");
    expect(document.title).toBe("Comprobante de donación · Truway Pay");
  });

  it("al navegar, el foco pasa al contenido nuevo", async () => {
    await go("#/cobrar");
    const main = app().querySelector("main")!;
    expect(main.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(main);
  });

  it("#como baja a esa sección de la portada", async () => {
    await go("#/cobrar");
    await go("#como");
    expect(app().textContent).toBe("inicio");
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto" });
  });

  it("si cambia de pantalla antes de que llegue la anterior, no la arma", async () => {
    await go("#/");
    const before = cobrar.calls;
    location.hash = "#/cobrar";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await go("#/recibo/h2");
    await vi.waitFor(() => expect(app().textContent).toBe("recibo|h2"));
    expect(cobrar.calls).toBe(before);
  });
});

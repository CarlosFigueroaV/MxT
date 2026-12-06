// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { dashSidebar } from "./dash-sidebar";

const make = (email: string | null = "ana@fundacion.org") => {
  const onLeave = vi.fn();
  const access = document.createElement("section");
  access.className = "access";
  access.textContent = "Mostrar mi código de acceso";
  const sidebar = dashSidebar({ email, access, onLeave });
  return { sidebar, onLeave, access };
};

describe("barra lateral de Mi fundación", () => {
  it("lleva la marca a la portada y marca Inicio como la pantalla actual", () => {
    const { sidebar } = make();
    expect(sidebar.el.querySelector<HTMLAnchorElement>("a.dash-brand")!.getAttribute("href")).toBe("#/");
    expect(sidebar.el.querySelector(".dash-brand")!.textContent).toContain("Truway Pay");
    const home = sidebar.el.querySelector<HTMLAnchorElement>('a[aria-current="page"]')!;
    expect(home.textContent).toContain("Inicio");
    expect(home.getAttribute("href")).toBe("#/fundacion");
  });

  it("ofrece crear una campaña nueva", () => {
    const link = make().sidebar.el.querySelector<HTMLAnchorElement>('a[href="#/cobrar"]')!;
    expect(link.textContent).toContain("Nueva campaña");
  });

  it("agrupa los enlaces en Campañas y Cuenta, y la Cuenta lleva el código de acceso y Salir", () => {
    const { sidebar, access } = make();
    const groups = [...sidebar.el.querySelectorAll(".dash-group")].map((g) => g.textContent);
    expect(groups).toEqual(["Campañas", "Cuenta"]);
    expect(sidebar.el.contains(access)).toBe(true);
    expect([...sidebar.el.querySelectorAll("button")].some((b) => b.textContent === "Salir")).toBe(true);
  });

  it("Salir avisa a quien lo usa, sin salir por su cuenta", () => {
    const { sidebar, onLeave } = make();
    [...sidebar.el.querySelectorAll("button")].find((b) => b.textContent === "Salir")!.click();
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("muestra a quien entró: iniciales, nombre y correo", () => {
    const { sidebar } = make();
    sidebar.setName("Fundación Luz");
    expect(sidebar.el.querySelector(".dash-avatar")!.textContent).toBe("FL");
    expect(sidebar.el.querySelector(".dash-user strong")!.textContent).toBe("Fundación Luz");
    expect(sidebar.el.querySelector(".dash-user-email")!.textContent).toBe("ana@fundacion.org");
  });

  it("con una sola palabra usa una inicial, y sin nombre dice Mi fundación", () => {
    const { sidebar } = make();
    sidebar.setName("perritoygatos");
    expect(sidebar.el.querySelector(".dash-avatar")!.textContent).toBe("P");
    sidebar.setName("   ");
    expect(sidebar.el.querySelector(".dash-user strong")!.textContent).toBe("Mi fundación");
    expect(sidebar.el.querySelector(".dash-avatar")!.textContent).toBe("MF");
  });

  it("quien entró con código y no con correo no ve un renglón de correo vacío", () => {
    const { sidebar } = make(null);
    expect(sidebar.el.querySelector<HTMLElement>(".dash-user-email")!.hidden).toBe(true);
  });

  it("el nombre se muestra como texto, nunca como HTML", () => {
    const { sidebar } = make();
    sidebar.setName("<img src=x>");
    expect(sidebar.el.querySelector(".dash-user img")).toBeNull();
    expect(sidebar.el.querySelector(".dash-user strong")!.textContent).toBe("<img src=x>");
  });
});

// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { h, mount } from "./dom";

describe("helper de DOM", () => {
  it("pone atributos, booleanos y texto como nodos de texto", () => {
    const el = h("button", { class: "btn", disabled: true, hidden: false, "aria-label": "Donar" }, "Donar ", null, false, "ya");
    expect(el.className).toBe("btn");
    expect(el.hasAttribute("disabled")).toBe(true);
    expect(el.hasAttribute("hidden")).toBe(false);
    expect(el.getAttribute("aria-label")).toBe("Donar");
    expect(el.textContent).toBe("Donar ya");
  });

  it("nunca interpreta el texto como HTML", () => {
    const el = h("p", {}, "<img src=x onerror=alert(1)>");
    expect(el.querySelector("img")).toBeNull();
    expect(el.textContent).toBe("<img src=x onerror=alert(1)>");
  });

  it("las funciones se vuelven escuchas de eventos", () => {
    const onClick = vi.fn();
    const el = h("button", { onclick: onClick });
    el.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("mount reemplaza el contenido y salta los vacíos", () => {
    const root = h("main", {}, h("p", {}, "viejo"));
    mount(root, h("h1", {}, "nuevo"), null, "texto");
    expect(root.childNodes).toHaveLength(2);
    expect(root.textContent).toBe("nuevotexto");
  });
});

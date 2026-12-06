// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { ICON_NAMES, icon } from "./icons";

describe("iconos del panel", () => {
  it("cada icono es un SVG decorativo: no se lee en voz alta ni toma el foco", () => {
    for (const name of ICON_NAMES) {
      const svg = icon(name);
      expect(svg.tagName.toLowerCase()).toBe("svg");
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
      expect(svg.querySelectorAll("path").length).toBeGreaterThan(0);
    }
  });

  it("hereda el color del texto para verse bien en el tema oscuro", () => {
    expect(icon("home").getAttribute("stroke")).toBe("currentColor");
  });

  it("incluye los iconos que usa el panel", () => {
    expect([...ICON_NAMES]).toEqual(expect.arrayContaining(["home", "plus", "key", "logout", "wallet", "flag", "heart", "users", "pulse", "folder"]));
  });
});

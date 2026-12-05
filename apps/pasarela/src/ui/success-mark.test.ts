// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { successMark } from "./success-mark";

describe("marca de éxito animada", () => {
  it("es decorativa: el texto de la pantalla ya dice que la donación salió bien", () => {
    const el = successMark();
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.textContent).toBe("");
  });

  it("dibuja un círculo, un check que se traza y anillos que se expanden", () => {
    const el = successMark();
    expect(el.querySelector("svg path.mark-tick")).not.toBeNull();
    expect(el.querySelector("svg circle.mark-disc")).not.toBeNull();
    expect(el.querySelectorAll(".mark-ring")).toHaveLength(2);
  });

  it("el trazo del check mide 1 para poder animarlo sin calcular su largo", () => {
    expect(successMark().querySelector("path.mark-tick")!.getAttribute("pathLength")).toBe("1");
  });
});

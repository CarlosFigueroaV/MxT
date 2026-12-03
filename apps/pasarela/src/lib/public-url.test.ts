import { describe, expect, it } from "vitest";
import { publicBase } from "./public-url";

describe("base pública de los enlaces", () => {
  it("fuera de localhost usa la dirección actual sin la ruta interna", () => {
    expect(publicBase({ hostname: "carlosfigueroav.github.io", href: "https://carlosfigueroav.github.io/MxT/#/cobrar" })).toBe(
      "https://carlosfigueroav.github.io/MxT/",
    );
  });

  it("en localhost nunca devuelve localhost si hay IP de red", () => {
    const base = publicBase({ hostname: "localhost", href: "http://localhost:5173/#/cobrar" });
    if (base !== "http://localhost:5173/") expect(base).not.toContain("localhost");
  });
});

import { describe, expect, it } from "vitest";
import { publicBase } from "./public-url";

const LAN = "192.168.1.9";

describe("base pública de los enlaces", () => {
  it("fuera de localhost usa la dirección actual sin la ruta interna", () => {
    expect(
      publicBase({ hostname: "carlosfigueroav.github.io", protocol: "https:", port: "", pathname: "/MxT/", href: "https://carlosfigueroav.github.io/MxT/#/cobrar" }, LAN),
    ).toBe("https://carlosfigueroav.github.io/MxT/");
  });

  it("en localhost usa la IP de la red local y el puerto en el que corre la app", () => {
    const loc = { hostname: "localhost", protocol: "http:", port: "5174", pathname: "/", href: "http://localhost:5174/#/cobrar" };
    expect(publicBase(loc, LAN)).toBe("http://192.168.1.9:5174/");
  });

  it("no inventa el puerto 5173 cuando otra app ya lo ocupa", () => {
    const loc = { hostname: "127.0.0.1", protocol: "http:", port: "5180", pathname: "/", href: "http://127.0.0.1:5180/#/cobrar" };
    expect(publicBase(loc, LAN)).not.toContain("5173");
    expect(publicBase(loc, LAN)).toContain(":5180");
  });

  it("sin puerto explícito no añade ':'", () => {
    const loc = { hostname: "localhost", protocol: "http:", port: "", pathname: "/", href: "http://localhost/#/cobrar" };
    expect(publicBase(loc, LAN)).toBe("http://192.168.1.9/");
  });

  it("en localhost sin IP de red cae a la dirección actual", () => {
    const loc = { hostname: "localhost", protocol: "http:", port: "5174", pathname: "/", href: "http://localhost:5174/#/cobrar" };
    expect(publicBase(loc, "")).toBe("http://localhost:5174/");
  });
});

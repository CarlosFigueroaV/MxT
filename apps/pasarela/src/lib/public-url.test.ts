import { describe, expect, it } from "vitest";
import { PUBLISHED_URL, publicBase } from "./public-url";

const at = (href: string) => ({ hostname: new URL(href).hostname, href });

describe("base pública de los enlaces", () => {
  it("en la app publicada usa la dirección actual sin la ruta interna", () => {
    expect(publicBase(at("https://carlosfigueroav.github.io/MxT/#/cobrar"), "")).toBe("https://carlosfigueroav.github.io/MxT/");
  });

  it("en otro dominio (Vercel, IPFS) usa ese dominio", () => {
    expect(publicBase(at("https://truway-pay.vercel.app/#/cobrar"), "")).toBe("https://truway-pay.vercel.app/");
  });

  it("en este computador usa la app publicada, que abre desde cualquier celular", () => {
    expect(publicBase(at("http://localhost:5173/#/cobrar"), "")).toBe(PUBLISHED_URL);
    expect(publicBase(at("http://127.0.0.1:4173/#/cobrar"), "")).toBe(PUBLISHED_URL);
    expect(publicBase(at("http://[::1]:5173/#/cobrar"), "")).toBe(PUBLISHED_URL);
  });

  it("abierta por la IP de la red local también usa la app publicada", () => {
    for (const ip of ["192.168.1.9", "10.0.0.4", "172.16.5.2", "172.31.255.1"]) {
      expect(publicBase(at(`http://${ip}:5173/#/cobrar`), ""), ip).toBe(PUBLISHED_URL);
    }
  });

  it("una IP pública no se confunde con la red local", () => {
    expect(publicBase(at("http://172.32.0.1/#/cobrar"), "")).toBe("http://172.32.0.1/");
    expect(publicBase(at("http://11.0.0.1/#/cobrar"), "")).toBe("http://11.0.0.1/");
  });

  it("VITE_PUBLIC_URL manda sobre todo lo demás", () => {
    expect(publicBase(at("http://localhost:5173/#/cobrar"), "https://pay.truway.xyz/")).toBe("https://pay.truway.xyz/");
  });
});

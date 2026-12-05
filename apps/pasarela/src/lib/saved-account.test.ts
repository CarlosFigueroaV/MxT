// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoStorageKey, hasSavedAccount } from "./saved-account";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("¿hay una cuenta guardada en este navegador?", () => {
  it("la llave de almacenamiento es por rol", () => {
    expect(demoStorageKey("cobrar")).toBe("mxt.demo.cobrar");
    expect(demoStorageKey("pagar")).toBe("mxt.demo.pagar");
  });

  it("sin nada guardado, no", () => {
    expect(hasSavedAccount("cobrar")).toBe(false);
  });

  it("con la cuenta de la fundación guardada, sí; la del donante no cuenta", () => {
    localStorage.setItem("mxt.demo.pagar", "S");
    expect(hasSavedAccount("cobrar")).toBe(false);
    localStorage.setItem("mxt.demo.cobrar", "S");
    expect(hasSavedAccount("cobrar")).toBe(true);
  });

  it("también la encuentra si el navegador solo dejó usar la sesión", () => {
    sessionStorage.setItem("mxt.demo.cobrar", "S");
    expect(hasSavedAccount("cobrar")).toBe(true);
  });

  it("si el almacenamiento está bloqueado, no rompe: no hay cuenta", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("bloqueado"); } });
    vi.stubGlobal("sessionStorage", { getItem: () => { throw new Error("bloqueado"); } });
    expect(hasSavedAccount("cobrar")).toBe(false);
    vi.unstubAllGlobals();
  });
});

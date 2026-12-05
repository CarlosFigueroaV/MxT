// @vitest-environment happy-dom
import { Account, Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoAccountExists, demoSecret, importDemo, restoreDemo, saveDemo } from "./demo";

const horizon = vi.hoisted(() => ({ loadAccount: vi.fn() }));
vi.mock("../lib/network", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/network")>()),
  horizon: () => ({ loadAccount: horizon.loadAccount }),
}));

const notFound = () => Object.assign(new Error("Not Found"), { response: { status: 404 } });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  horizon.loadAccount.mockReset().mockImplementation(async (id: string) => new Account(id, "1"));
});

describe("código de acceso de la fundación", () => {
  it("sin cuenta guardada no hay código", () => {
    expect(demoSecret("cobrar")).toBeNull();
  });

  it("con cuenta guardada devuelve su código, que es el que se necesita para entrar de nuevo", () => {
    const kp = Keypair.random();
    localStorage.setItem("mxt.demo.cobrar", kp.secret());
    expect(demoSecret("cobrar")).toBe(kp.secret());
  });

  it("entrar con el código restaura la misma cuenta y la deja guardada en este navegador", async () => {
    const kp = Keypair.random();
    const wallet = await importDemo("cobrar", `  ${kp.secret()}\n`);
    expect(wallet.publicKey).toBe(kp.publicKey());
    expect(restoreDemo("cobrar")?.publicKey).toBe(kp.publicKey());
    expect(horizon.loadAccount).toHaveBeenCalledWith(kp.publicKey());
  });

  it("un código mal copiado se rechaza sin guardar nada", async () => {
    for (const bad of ["", "hola", "S123", Keypair.random().publicKey(), Keypair.random().secret().slice(0, -2)]) {
      await expect(importDemo("cobrar", bad)).rejects.toThrow("no es válido");
    }
    expect(localStorage.getItem("mxt.demo.cobrar")).toBeNull();
    expect(horizon.loadAccount).not.toHaveBeenCalled();
  });

  it("una llave que no existe en la red de pruebas (por ejemplo, de una cuenta real) no se guarda", async () => {
    horizon.loadAccount.mockRejectedValue(notFound());
    await expect(importDemo("cobrar", Keypair.random().secret())).rejects.toThrow("red de pruebas");
    expect(localStorage.getItem("mxt.demo.cobrar")).toBeNull();
  });

  it("si la red falla no se disfraza de código inválido", async () => {
    horizon.loadAccount.mockRejectedValue(new Error("sin red"));
    await expect(importDemo("cobrar", Keypair.random().secret())).rejects.toThrow("internet");
    expect(localStorage.getItem("mxt.demo.cobrar")).toBeNull();
  });

  it("reemplaza la cuenta anterior de este navegador", async () => {
    const first = Keypair.random();
    const second = Keypair.random();
    localStorage.setItem("mxt.demo.cobrar", first.secret());
    await importDemo("cobrar", second.secret());
    expect(restoreDemo("cobrar")?.publicKey).toBe(second.publicKey());
  });
});

describe("¿la cuenta de esa llave ya existe en la red de pruebas?", () => {
  it("si existe, sí", async () => {
    expect(await demoAccountExists(Keypair.random().secret())).toBe(true);
  });

  it("si la red dice que no existe, no", async () => {
    horizon.loadAccount.mockRejectedValue(notFound());
    expect(await demoAccountExists(Keypair.random().secret())).toBe(false);
  });

  it("si la red falla no lo confunde con que no existe", async () => {
    horizon.loadAccount.mockRejectedValue(new Error("sin red"));
    await expect(demoAccountExists(Keypair.random().secret())).rejects.toThrow("internet");
  });
});

describe("guardar la cuenta que ya se verificó", () => {
  it("la deja guardada y devuelve su billetera", () => {
    const kp = Keypair.random();
    expect(saveDemo("cobrar", kp.secret()).publicKey).toBe(kp.publicKey());
    expect(restoreDemo("cobrar")?.publicKey).toBe(kp.publicKey());
  });
});

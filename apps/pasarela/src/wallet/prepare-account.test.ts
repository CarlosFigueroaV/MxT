import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Wallet } from "./types";

const demo = vi.hoisted(() => ({ createDemo: vi.fn(), restoreDemo: vi.fn() }));
vi.mock("./demo", () => demo);

import { prepareAccount, type AccountStatus } from "./prepare-account";

const wallet = (publicKey: string): Wallet => ({ kind: "demo", publicKey, sign: async (xdr) => xdr });
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  demo.createDemo.mockReset();
  demo.restoreDemo.mockReset();
  demo.restoreDemo.mockReturnValue(null);
});

describe("cuenta de la fundación preparada en segundo plano", () => {
  it("reutiliza la cuenta guardada y no crea otra", () => {
    demo.restoreDemo.mockReturnValue(wallet("GGUARDADA"));
    const account = prepareAccount();
    expect(account.status()).toEqual({ kind: "ready", publicKey: "GGUARDADA" });
    expect(demo.createDemo).not.toHaveBeenCalled();
  });

  it("empieza a crear la cuenta de inmediato, sin esperar a que la persona haga clic", () => {
    demo.createDemo.mockReturnValue(new Promise(() => undefined));
    const account = prepareAccount();
    expect(demo.createDemo).toHaveBeenCalledTimes(1);
    expect(account.status()).toEqual({ kind: "creating", step: "crear" });
  });

  it("avisa de cada paso y termina lista", async () => {
    demo.createDemo.mockImplementation(async (_role, onStep) => {
      onStep("fondear");
      onStep("activar");
      onStep("listo");
      return wallet("GNUEVA");
    });
    const account = prepareAccount();
    const seen: AccountStatus[] = [];
    account.subscribe((s) => seen.push(s));
    await tick();
    expect(seen[0]).toMatchObject({ kind: "creating" });
    expect(account.status()).toEqual({ kind: "ready", publicKey: "GNUEVA" });
    expect(seen.at(-1)).toEqual({ kind: "ready", publicKey: "GNUEVA" });
  });

  it("quien se suscribe recibe de inmediato el estado actual", () => {
    demo.restoreDemo.mockReturnValue(wallet("GLISTA"));
    const received: AccountStatus[] = [];
    prepareAccount().subscribe((s) => received.push(s));
    expect(received).toEqual([{ kind: "ready", publicKey: "GLISTA" }]);
  });

  it("si falla muestra el mensaje y deja reintentar", async () => {
    demo.createDemo.mockRejectedValueOnce(new Error("No pudimos darte saldo de prueba. Inténtalo en un minuto."));
    demo.createDemo.mockResolvedValueOnce(wallet("GRETRY"));
    const account = prepareAccount();
    await tick();
    expect(account.status()).toEqual({ kind: "failed", message: "No pudimos darte saldo de prueba. Inténtalo en un minuto." });
    account.retry();
    await tick();
    expect(account.status()).toEqual({ kind: "ready", publicKey: "GRETRY" });
    expect(demo.createDemo).toHaveBeenCalledTimes(2);
  });

  it("reintentar mientras ya se está creando no crea una segunda cuenta", () => {
    demo.createDemo.mockReturnValue(new Promise(() => undefined));
    const account = prepareAccount();
    account.retry();
    account.retry();
    expect(demo.createDemo).toHaveBeenCalledTimes(1);
  });

  it("un error que no es de la pasarela se cuenta con una frase clara, no con texto técnico", async () => {
    demo.createDemo.mockRejectedValue(new TypeError("Failed to fetch"));
    const account = prepareAccount();
    await tick();
    const status = account.status();
    expect(status.kind).toBe("failed");
    expect(JSON.stringify(status)).not.toContain("Failed to fetch");
  });
});

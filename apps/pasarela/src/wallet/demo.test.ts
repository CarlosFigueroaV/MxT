// @vitest-environment happy-dom
import { Account, Transaction, TransactionBuilder, Keypair } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK } from "../lib/network";
import { createDemo, createDemoFrom, forgetDemo, restoreDemo, type DemoStep } from "./demo";

const submitted = vi.hoisted(() => ({ txs: [] as unknown[] }));

vi.mock("../lib/network", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/network")>();
  return {
    ...original,
    horizon: () => ({
      loadAccount: async (id: string) => new Account(id, "5"),
      submitTransaction: async (tx: unknown) => {
        submitted.txs.push(tx);
        return { hash: "h", ledger: 1 };
      },
    }),
  };
});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  submitted.txs = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("cuenta de prueba", () => {
  it("la fundación: Friendbot, activa dólares digitales y queda guardada en el navegador", async () => {
    const friendbot = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", friendbot);
    const steps: DemoStep[] = [];
    const wallet = await createDemo("cobrar", (s) => steps.push(s));
    expect(steps).toEqual(["crear", "fondear", "activar", "listo"]);
    expect(friendbot).toHaveBeenCalledWith(`${NETWORK.friendbotUrl}/?addr=${wallet.publicKey}`);
    const tx = submitted.txs[0] as Transaction;
    expect(tx.operations.map((o) => o.type)).toEqual(["changeTrust"]);
    expect(restoreDemo("cobrar")?.publicKey).toBe(wallet.publicKey);
    expect(restoreDemo("pagar")).toBeNull();
    expect(localStorage.getItem("mxt.demo.cobrar")).not.toBeNull();
    expect(sessionStorage.getItem("mxt.demo.cobrar")).toBeNull();
  });

  it("la cuenta sigue ahí al volver otro día: no depende de la pestaña", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    const wallet = await createDemo("pagar", () => undefined);
    sessionStorage.clear(); // cerrar la pestaña borra sessionStorage, no localStorage
    expect(restoreDemo("pagar")?.publicKey).toBe(wallet.publicKey);
  });

  it("las cuentas que ya estaban guardadas en la pestaña siguen funcionando", () => {
    const kp = Keypair.random();
    sessionStorage.setItem("mxt.demo.cobrar", kp.secret());
    expect(restoreDemo("cobrar")?.publicKey).toBe(kp.publicKey());
  });

  it("olvidar la cuenta la borra de los dos lugares", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    await createDemo("pagar", () => undefined);
    sessionStorage.setItem("mxt.demo.pagar", Keypair.random().secret());
    forgetDemo("pagar");
    expect(restoreDemo("pagar")).toBeNull();
    expect(localStorage.getItem("mxt.demo.pagar")).toBeNull();
    expect(sessionStorage.getItem("mxt.demo.pagar")).toBeNull();
  });

  it("si el navegador bloquea el almacenamiento, la cuenta se crea igual y no se rompe nada", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    const blocked = () => {
      throw new DOMException("bloqueado", "SecurityError");
    };
    const store = { getItem: blocked, setItem: blocked, removeItem: blocked };
    vi.stubGlobal("localStorage", store);
    vi.stubGlobal("sessionStorage", store);
    const wallet = await createDemo("cobrar", () => undefined);
    expect(wallet.kind).toBe("demo");
    expect(restoreDemo("cobrar")).toBeNull();
    expect(() => forgetDemo("cobrar")).not.toThrow();
  });

  it("un valor guardado que no es una llave válida se ignora", () => {
    localStorage.setItem("mxt.demo.pagar", "esto-no-es-una-llave");
    expect(restoreDemo("pagar")).toBeNull();
  });

  it("quien dona además cambia 100 lumens a dólares digitales", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    const wallet = await createDemo("pagar", () => undefined);
    const tx = submitted.txs[0] as Transaction;
    expect(tx.operations.map((o) => o.type)).toEqual(["changeTrust", "pathPaymentStrictSend"]);
    expect(tx.operations[1]).toMatchObject({ sendAmount: "100.0000000", destination: wallet.publicKey });
  });

  it("si Friendbot falla no guarda nada y lo dice", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await expect(createDemo("cobrar", () => undefined)).rejects.toThrow("No pudimos darte saldo de prueba");
    expect(restoreDemo("cobrar")).toBeNull();
  });

  it("la cuenta restaurada firma transacciones de testnet", async () => {
    const kp = Keypair.random();
    localStorage.setItem("mxt.demo.pagar", kp.secret());
    const wallet = restoreDemo("pagar")!;
    const tx = new TransactionBuilder(new Account(kp.publicKey(), "1"), { fee: "100", networkPassphrase: NETWORK.passphrase }).setTimeout(30).build();
    const signed = TransactionBuilder.fromXDR(await wallet.sign(tx.toXDR()), NETWORK.passphrase);
    expect(signed.signatures).toHaveLength(1);
    expect(wallet.kind).toBe("demo");
  });
});

describe("cuenta de prueba con una llave dada (correo y contraseña)", () => {
  it("crea justo la cuenta de esa llave: Friendbot, dólares digitales y queda guardada", async () => {
    const friendbot = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", friendbot);
    const kp = Keypair.random();
    const steps: DemoStep[] = [];
    const wallet = await createDemoFrom("cobrar", kp.secret(), (s) => steps.push(s));
    expect(wallet.publicKey).toBe(kp.publicKey());
    expect(steps).toEqual(["crear", "fondear", "activar", "listo"]);
    expect(friendbot).toHaveBeenCalledWith(`${NETWORK.friendbotUrl}/?addr=${kp.publicKey()}`);
    expect((submitted.txs[0] as Transaction).operations.map((o) => o.type)).toEqual(["changeTrust"]);
    expect(restoreDemo("cobrar")?.publicKey).toBe(kp.publicKey());
  });

  it("si Friendbot falla no guarda nada", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    await expect(createDemoFrom("cobrar", Keypair.random().secret(), () => undefined)).rejects.toThrow("saldo de prueba");
    expect(restoreDemo("cobrar")).toBeNull();
  });
});

// @vitest-environment happy-dom
import { Account, Keypair, Transaction, TransactionBuilder, scValToNative, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK } from "./network";

const TREASURY = "CDMFCWRNCSLMR7O2WPDBDITI7CHI5255VUESJ2Y5OATZ2DE4NO7TNMTM";
const USDC = 10_000_000n;

const chain = vi.hoisted(() => ({ sent: [] as string[], failAt: -1, balance: 0n, withdrawn: 0n, nextId: 7n }));

vi.mock("./treasury", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./treasury")>()),
  ensureCoAdminFunded: vi.fn(async () => undefined),
}));

vi.mock("./truway", async (importOriginal) => {
  const real = await importOriginal<typeof import("./truway")>();
  return {
    ...real,
    campaignBalance: async () => chain.balance,
    campaignWithdrawn: async () => chain.withdrawn,
    sorobanRpc: () => ({
      getAccount: async (id: string) => new Account(id, "100"),
      prepareTransaction: async (tx: Transaction) => tx,
      sendTransaction: async (tx: Transaction) => {
        chain.sent.push(tx.toXDR());
        return { status: chain.sent.length - 1 === chain.failAt ? "ERROR" : "PENDING", hash: `hash${chain.sent.length}` };
      },
      getTransaction: async () => ({ status: "SUCCESS", returnValue: xdr.ScVal.scvU64(xdr.Uint64.fromString(String(chain.nextId))) }),
    }),
  };
});

import { coAdminKeypair, ensureCoAdminFunded } from "./treasury";
import { withdraw } from "./withdraw";

const founder = Keypair.random();
const wallet = {
  kind: "demo" as const,
  publicKey: founder.publicKey(),
  async sign(txXdr: string) {
    const tx = TransactionBuilder.fromXDR(txXdr, NETWORK.passphrase);
    tx.sign(founder);
    return tx.toXDR();
  },
};

const sent = () =>
  chain.sent.map((x) => {
    const tx = TransactionBuilder.fromXDR(x, NETWORK.passphrase) as Transaction;
    const call = (tx.operations[0] as unknown as { func: { invokeContract: { functionName: string | Uint8Array; args: xdr.ScVal[] } } }).func.invokeContract;
    return { source: tx.source, method: String(call.functionName), args: call.args.map((a) => scValToNative(a) as unknown) };
  });

beforeEach(() => {
  chain.sent = [];
  chain.failAt = -1;
  chain.balance = 50n * USDC;
  chain.withdrawn = 0n;
});

describe("retirar lo recaudado de una campaña", () => {
  it("presupuesto y pago, cada uno propuesto por la fundación y aprobado por el segundo administrador", async () => {
    const coAdmin = coAdminKeypair(founder.secret());
    await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC);
    const calls = sent();
    expect(calls.map((c) => c.method)).toEqual(["propose", "approve", "propose", "approve"]);
    expect(calls.map((c) => c.source)).toEqual([founder.publicKey(), coAdmin.publicKey(), founder.publicKey(), coAdmin.publicKey()]);
  });

  it("se asegura de que el segundo administrador tenga fondos antes de enviar nada", async () => {
    vi.mocked(ensureCoAdminFunded).mockClear();
    await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 5n * USDC);
    expect(ensureCoAdminFunded).toHaveBeenCalledOnce();
    expect(vi.mocked(ensureCoAdminFunded).mock.calls[0]?.[0].publicKey()).toBe(coAdminKeypair(founder.secret()).publicKey());
  });

  it("si no se pueden conseguir los fondos del segundo administrador, no envía nada", async () => {
    vi.mocked(ensureCoAdminFunded).mockRejectedValueOnce(new Error("sin fondos"));
    await expect(withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 5n * USDC)).rejects.toThrow("sin fondos");
    expect(chain.sent).toHaveLength(0);
  });

  it("el presupuesto cubre justo lo que se retira, sumado a lo ya retirado", async () => {
    chain.withdrawn = 5n * USDC;
    await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC);
    const [, budget] = sent()[0].args as [string, [string, { amount: bigint; currency: string }]];
    expect(budget[0]).toBe("SetBudget");
    expect(budget[1].amount).toBe(25n * USDC);
    expect(budget[1].currency).toBe("USDC");
  });

  it("el pago lleva a la cuenta de la fundación y el monto pedido, con un comprobante propio", async () => {
    await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC);
    const [, pay] = sent()[2].args as [string, [string, { to: string; amount: bigint; receipt_hash: Uint8Array }]];
    expect(pay[0]).toBe("Pay");
    expect(pay[1].to).toBe(founder.publicKey());
    expect(pay[1].amount).toBe(20n * USDC);
    expect(pay[1].receipt_hash).toHaveLength(32);
  });

  it("cada aprobación apunta al número de propuesta que devolvió la red", async () => {
    chain.nextId = 11n;
    await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC);
    expect(sent()[1].args[1]).toBe(11n);
    expect(sent()[3].args[1]).toBe(11n);
  });

  it("devuelve la transacción del pago, que es la que mueve el dinero", async () => {
    const result = await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC);
    expect(result).toEqual({ hash: "hash4", amount: 20n * USDC });
  });

  it("avisa de cada paso para mostrarlo en pantalla", async () => {
    const steps: string[] = [];
    await withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC, (s) => steps.push(s));
    expect(steps).toHaveLength(2);
  });

  it("no retira más de lo que hay y no envía nada", async () => {
    await expect(withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 60n * USDC)).rejects.toThrow(/no hay tanto/i);
    expect(chain.sent).toHaveLength(0);
  });

  it("no retira cero", async () => {
    await expect(withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 0n)).rejects.toThrow(/monto/i);
    expect(chain.sent).toHaveLength(0);
  });

  it("si la red rechaza un paso, lo dice en palabras simples y no sigue", async () => {
    chain.failAt = 1;
    await expect(withdraw(wallet, founder.secret(), TREASURY, "MxT-AB23CD", 20n * USDC)).rejects.toThrow(/retiro/i);
    expect(chain.sent).toHaveLength(2);
  });
});

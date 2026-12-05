import { Account, Asset, Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Charge } from "./charge";
import { NETWORK, USDC_ISSUER } from "./network";
import { convertToUsdc, pay } from "./payments";
import type { Quote } from "./quotes";
import type { Wallet } from "../wallet/types";

const submitted = vi.hoisted(() => ({ txs: [] as unknown[] }));

vi.mock("./network", async (importOriginal) => {
  const original = await importOriginal<typeof import("./network")>();
  return {
    ...original,
    horizon: () => ({
      loadAccount: async (id: string) => new Account(id, "10"),
      submitTransaction: async (tx: unknown) => {
        submitted.txs.push(tx);
        return { hash: "h1", ledger: 77 };
      },
    }),
  };
});

const kp = Keypair.random();
const wallet: Wallet = {
  kind: "demo",
  publicKey: kp.publicKey(),
  sign: async (xdr) => {
    const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
    tx.sign(kp);
    return tx.toXDR();
  },
};
const foundation = Keypair.random().publicKey();
const charge: Charge = { v: 1, to: foundation, asset: "USDC", amount: "14.54", memo: "MxT-AB23CD", merchant: "Fundación Luz", title: "" };
const usdc = new Asset("USDC", USDC_ISSUER);
const direct: Quote = { send: "USDC", sendAmount: "14.54", sendMax: "14.54", dest: "USDC", destAmount: "14.54", path: [], at: 0 };
const fromXlm: Quote = { send: "XLM", sendAmount: "100", sendMax: "101", dest: "USDC", destAmount: "14.54", path: [], at: 0 };

const last = () => submitted.txs.at(-1) as Transaction;

beforeEach(() => (submitted.txs = []));

describe("pagos", () => {
  it("en la misma moneda es un pago directo, firmado y con el memo del enlace", async () => {
    const res = await pay(charge, direct, wallet);
    expect(res).toMatchObject({ hash: "h1", ledger: 77 });
    const tx = last();
    expect(tx.signatures).toHaveLength(1);
    expect(tx.memo.type).toBe("text");
    expect(Buffer.from(tx.memo.value as Uint8Array).toString()).toBe("MxT-AB23CD");
    expect(tx.operations[0]).toMatchObject({ type: "payment", destination: foundation, amount: "14.5400000" });
  });

  it("en otra moneda convierte en el mismo pago y nunca firma más del máximo", async () => {
    await pay(charge, fromXlm, wallet);
    const op = last().operations[0];
    expect(op).toMatchObject({ type: "pathPaymentStrictReceive", sendMax: "101.0000000", destAmount: "14.5400000", destination: foundation });
    expect((op as { destAsset: Asset }).destAsset.equals(usdc)).toBe(true);
  });

  it("convertToUsdc se paga a sí misma para tener dólares digitales antes de fund()", async () => {
    await convertToUsdc(fromXlm, wallet, "14.54", "MxT-AB23CD");
    expect(last().operations[0]).toMatchObject({ type: "pathPaymentStrictReceive", destination: wallet.publicKey });
  });
});

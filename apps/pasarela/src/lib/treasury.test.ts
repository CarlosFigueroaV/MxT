// @vitest-environment happy-dom
import { Address, Account, Keypair, Transaction, TransactionBuilder, scValToNative, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK } from "./network";
import { localFoundation } from "./foundation";

const OWN = "CDMFCWRNCSLMR7O2WPDBDITI7CHI5255VUESJ2Y5OATZ2DE4NO7TNMTM";
const SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const chain = vi.hoisted(() => ({ sent: [] as string[], result: "SUCCESS" as string }));

vi.mock("./truway", async (importOriginal) => {
  const real = await importOriginal<typeof import("./truway")>();
  return {
    ...real,
    sorobanRpc: () => ({
      getAccount: async (id: string) => new Account(id, "100"),
      prepareTransaction: async (tx: Transaction) => tx,
      sendTransaction: async (tx: Transaction) => {
        chain.sent.push(tx.toXDR());
        return { status: "PENDING", hash: "abc123" };
      },
      getTransaction: async () => ({ status: chain.result, returnValue: new Address(OWN).toScVal() }),
    }),
  };
});

vi.mock("./foundation", async (importOriginal) => {
  const real = await importOriginal<typeof import("./foundation")>();
  return { ...real, publishFoundation: vi.fn(async () => undefined) };
});

import { publishFoundation } from "./foundation";
import { coAdminKeypair, createTreasury, ensureTreasury } from "./treasury";

const founder = Keypair.random();
const wallet = {
  kind: "demo" as const,
  publicKey: founder.publicKey(),
  async sign(xdrText: string) {
    const tx = TransactionBuilder.fromXDR(xdrText, NETWORK.passphrase);
    tx.sign(founder);
    return tx.toXDR();
  },
};

const sentTx = () => TransactionBuilder.fromXDR(chain.sent[0], NETWORK.passphrase) as Transaction;
const constructorArgs = () => {
  const op = sentTx().operations[0] as unknown as { func: { createContractV2: { constructorArgs: xdr.ScVal[] } } };
  return op.func.createContractV2.constructorArgs;
};

beforeEach(() => {
  chain.sent = [];
  chain.result = "SUCCESS";
  localStorage.clear();
  vi.mocked(publishFoundation).mockClear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});

describe("el segundo administrador de la demostración", () => {
  it("sale siempre igual de la misma llave de la fundación", () => {
    const secret = founder.secret();
    expect(coAdminKeypair(secret).publicKey()).toBe(coAdminKeypair(secret).publicKey());
  });

  it("es una cuenta distinta a la de la fundación y cambia con ella", () => {
    const other = Keypair.random();
    expect(coAdminKeypair(founder.secret()).publicKey()).not.toBe(founder.publicKey());
    expect(coAdminKeypair(founder.secret()).publicKey()).not.toBe(coAdminKeypair(other.secret()).publicKey());
  });
});

describe("en el navegador no existe Buffer", () => {
  it("derivar al segundo administrador y crear la tesorería no lo necesitan", async () => {
    vi.stubGlobal("Buffer", undefined);
    try {
      const coAdmin = coAdminKeypair(founder.secret());
      await expect(createTreasury(wallet, coAdmin)).resolves.toBe(OWN);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("crear la tesorería de la fundación", () => {
  it("crea el contrato oficial con dos administradores distintos y los dólares digitales", async () => {
    const coAdmin = coAdminKeypair(founder.secret());
    expect(await createTreasury(wallet, coAdmin)).toBe(OWN);
    const [admins, token, symbol] = constructorArgs();
    expect(scValToNative(admins)).toEqual([founder.publicKey(), coAdmin.publicKey()]);
    expect(scValToNative(token)).toBe(SAC);
    expect(scValToNative(symbol)).toBe("USDC");
  });

  it("le da fondos de prueba al segundo administrador para que pueda aprobar", async () => {
    const coAdmin = coAdminKeypair(founder.secret());
    await createTreasury(wallet, coAdmin);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(expect.stringContaining(coAdmin.publicKey()));
  });

  it("si la cuenta del segundo administrador ya existe, sigue", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ detail: "createAccountAlreadyExist" }), { status: 400 }));
    await expect(createTreasury(wallet, coAdminKeypair(founder.secret()))).resolves.toBe(OWN);
  });

  it("si no puede darle fondos al segundo administrador, avisa y no crea nada", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("caído", { status: 503 }));
    await expect(createTreasury(wallet, coAdminKeypair(founder.secret()))).rejects.toThrow(/tesorería/i);
    expect(chain.sent).toHaveLength(0);
  });

  it("si la red rechaza la creación, lo dice en palabras simples", async () => {
    chain.result = "FAILED";
    await expect(createTreasury(wallet, coAdminKeypair(founder.secret()))).rejects.toThrow(/tesorería/i);
  });
});

describe("asegurar la tesorería de la fundación", () => {
  it("la primera vez la crea y la recuerda con la fecha de creación", async () => {
    const before = Date.now();
    const result = await ensureTreasury(wallet, founder.secret());
    expect(result.treasury).toBe(OWN);
    expect(result.treasuryAt).toBeGreaterThanOrEqual(before);
    expect(localFoundation(founder.publicKey())).toMatchObject({ treasury: OWN, treasuryAt: result.treasuryAt });
    expect(publishFoundation).toHaveBeenCalledOnce();
    expect(chain.sent).toHaveLength(1);
  });

  it("si ya tiene una, la reutiliza sin crear otra", async () => {
    await ensureTreasury(wallet, founder.secret());
    chain.sent = [];
    const again = await ensureTreasury(wallet, founder.secret());
    expect(again.treasury).toBe(OWN);
    expect(chain.sent).toHaveLength(0);
  });

  it("si falla subir el dato a la cuenta, igual queda recordada aquí", async () => {
    vi.mocked(publishFoundation).mockRejectedValueOnce(new Error("sin red"));
    await expect(ensureTreasury(wallet, founder.secret())).resolves.toMatchObject({ treasury: OWN });
    expect(localFoundation(founder.publicKey()).treasury).toBe(OWN);
  });
});

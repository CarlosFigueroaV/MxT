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

const horizonMock = vi.hoisted(() => ({ exists: true }));
vi.mock("./network", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./network")>()),
  horizon: () => ({
    loadAccount: async () => {
      if (!horizonMock.exists) throw Object.assign(new Error("Not Found"), { response: { status: 404 } });
      return {};
    },
  }),
}));

vi.mock("./foundation", async (importOriginal) => {
  const real = await importOriginal<typeof import("./foundation")>();
  return { ...real, publishFoundation: vi.fn(async () => undefined) };
});

import { publishFoundation } from "./foundation";
import { coAdminKeypair, createTreasury, ensureCoAdminFunded, ensureTreasury } from "./treasury";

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
  horizonMock.exists = true;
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

  it("no espera a los fondos del segundo administrador para crear la tesorería", async () => {
    vi.mocked(fetch).mockImplementation(() => new Promise(() => undefined)); // Friendbot nunca contesta
    await expect(createTreasury(wallet, coAdminKeypair(founder.secret()))).resolves.toBe(OWN);
  });

  it("si Friendbot falla al fondear al segundo administrador, la tesorería se crea igual", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("caído", { status: 503 }));
    await expect(createTreasury(wallet, coAdminKeypair(founder.secret()))).resolves.toBe(OWN);
    expect(chain.sent).toHaveLength(1);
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

describe("el segundo administrador tiene fondos antes de aprobar", () => {
  it("si su cuenta ya existe no pide nada", async () => {
    await ensureCoAdminFunded(coAdminKeypair(founder.secret()));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("si no existe, le pide fondos de prueba", async () => {
    horizonMock.exists = false;
    const coAdmin = coAdminKeypair(founder.secret());
    await ensureCoAdminFunded(coAdmin);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining(coAdmin.publicKey()));
  });

  it("si no se pueden conseguir los fondos, lo dice en palabras simples", async () => {
    horizonMock.exists = false;
    vi.mocked(fetch).mockResolvedValueOnce(new Response("caído", { status: 503 }));
    await expect(ensureCoAdminFunded(coAdminKeypair(founder.secret()))).rejects.toThrow(/segundo administrador/i);
  });

  it("si la cuenta ya existía cuando Friendbot contesta, sigue", async () => {
    horizonMock.exists = false;
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ detail: "createAccountAlreadyExist" }), { status: 400 }));
    await expect(ensureCoAdminFunded(coAdminKeypair(founder.secret()))).resolves.toBeUndefined();
  });
});

describe("la tesorería no hace esperar a quien crea la campaña", () => {
  it("no espera a que el dato se publique en la cuenta de la red", async () => {
    vi.mocked(publishFoundation).mockImplementationOnce(() => new Promise(() => undefined));
    await expect(ensureTreasury(wallet, founder.secret())).resolves.toMatchObject({ treasury: OWN });
  });

  it("dos pedidos a la vez crean una sola tesorería", async () => {
    const [a, b] = await Promise.all([ensureTreasury(wallet, founder.secret()), ensureTreasury(wallet, founder.secret())]);
    expect(a.treasury).toBe(b.treasury);
    expect(chain.sent).toHaveLength(1);
  });

  it("si la creación falla, el siguiente intento vuelve a probar", async () => {
    chain.result = "FAILED";
    await expect(ensureTreasury(wallet, founder.secret())).rejects.toThrow(/tesorería/i);
    chain.result = "SUCCESS";
    await expect(ensureTreasury(wallet, founder.secret())).resolves.toMatchObject({ treasury: OWN });
  });
});

import { Account, Address, Keypair, StrKey, Transaction, TransactionBuilder, hash, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK } from "./network";
import {
  NOT_OFFICIAL_TREASURY,
  OFFICIAL_TREASURY_WASM,
  TRUWAY,
  campaignBalance,
  campaignDonations,
  campaignTotal,
  campaignWithdrawn,
  fundDonation,
  isOfficialTreasury,
  sorobanRpc,
  sourceId,
} from "./truway";
import type { Wallet } from "../wallet/types";

// Un WASM falso que la prueba acepta como el código oficial de budget-treasury.
const OFFICIAL_WASM = Buffer.from("budget-treasury de prueba");
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
OFFICIAL_TREASURY_WASM.add(hex(new Uint8Array(hash(OFFICIAL_WASM))));
const contract = (n: number) => StrKey.encodeContract(Buffer.alloc(32, n));

// Pruebas sin red: se reemplazan los métodos del cliente RPC de Soroban.
const server = rpc.Server.prototype;
const donor = Keypair.random();
const wallet: Wallet = {
  kind: "demo",
  publicKey: donor.publicKey(),
  sign: async (txXdr) => {
    const tx = TransactionBuilder.fromXDR(txXdr, NETWORK.passphrase);
    tx.sign(donor);
    return tx.toXDR();
  },
};
const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });

beforeEach(() => {
  vi.spyOn(server, "getAccount").mockImplementation(async (id: string) => new Account(id, "1"));
  vi.spyOn(server, "prepareTransaction").mockImplementation(async (tx) => tx as never);
  vi.spyOn(server, "getContractWasmByContractId").mockResolvedValue(OFFICIAL_WASM);
});

describe("solo se dona a tesorerías oficiales", () => {
  it("la tesorería con el código oficial pasa y se recuerda", async () => {
    const id = contract(1);
    expect(await isOfficialTreasury(id)).toBe(true);
    expect(await isOfficialTreasury(id)).toBe(true);
    expect(server.getContractWasmByContractId).toHaveBeenCalledOnce();
  });

  it("otro contrato no pasa y fund() ni siquiera se envía", async () => {
    const id = contract(2);
    vi.spyOn(server, "getContractWasmByContractId").mockResolvedValue(Buffer.from("contrato que roba"));
    const send = vi.spyOn(server, "sendTransaction");
    await expect(fundDonation(wallet, id, "MxT-AB23CD", "15")).rejects.toThrow(NOT_OFFICIAL_TREASURY);
    expect(send).not.toHaveBeenCalled();
  });

  it("un contrato que no existe o un contrato de activo tampoco", async () => {
    vi.spyOn(server, "getContractWasmByContractId").mockRejectedValueOnce({ message: "Could not obtain contract instance from server" });
    expect(await isOfficialTreasury(contract(3))).toBe(false);
    vi.spyOn(server, "getContractWasmByContractId").mockRejectedValueOnce(new Error("Contract C… is a Stellar Asset Contract (SAC), which has no Wasm bytecode."));
    expect(await isOfficialTreasury(contract(4))).toBe(false);
  });

  it("sin red no decide: avisa y vuelve a consultar la próxima vez", async () => {
    const id = contract(5);
    vi.spyOn(server, "getContractWasmByContractId").mockRejectedValueOnce(new Error("fetch failed"));
    await expect(isOfficialTreasury(id)).rejects.toThrow("No pudimos verificar la tesorería");
    expect(await isOfficialTreasury(id)).toBe(true);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("cliente RPC", () => {
  it("es uno solo y apunta a testnet", () => {
    expect(sorobanRpc()).toBe(sorobanRpc());
    expect(TRUWAY.rpcUrl).toContain("testnet");
    expect(TRUWAY.explorerContract("CABC")).toBe("https://stellar.expert/explorer/testnet/contract/CABC?filter=events");
  });
});

describe("fundDonation", () => {
  it("firma fund(), espera la confirmación y devuelve el total nuevo de la campaña", async () => {
    const send = vi.spyOn(server, "sendTransaction").mockResolvedValue({ status: "PENDING", hash: "abc" } as never);
    vi.spyOn(server, "getTransaction")
      .mockResolvedValueOnce({ status: rpc.Api.GetTransactionStatus.NOT_FOUND } as never)
      .mockResolvedValueOnce({ status: rpc.Api.GetTransactionStatus.SUCCESS, ledger: 321, returnValue: i128(150_000_000n) } as never);
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const pending = fundDonation(wallet, TRUWAY.demoTreasury, "MxT-AB23CD", "15");
    await vi.runAllTimersAsync();
    const reg = await pending;
    expect(reg).toMatchObject({ hash: "abc", ledger: 321, total: 150_000_000n });
    const signed = send.mock.calls[0][0] as Transaction;
    expect(signed.signatures).toHaveLength(1);
    expect(signed.operations[0].type).toBe("invokeHostFunction");
    expect(Buffer.from(signed.toXDR(), "base64").includes("fund")).toBe(true);
  });

  it("si la red rechaza el envío avisa que el dinero no se movió", async () => {
    vi.spyOn(server, "sendTransaction").mockResolvedValue({ status: "ERROR", hash: "abc" } as never);
    await expect(fundDonation(wallet, TRUWAY.demoTreasury, "MxT-AB23CD", "15")).rejects.toThrow("Tu dinero no se movió");
  });

  it("si la transacción falla en el contrato también lo dice en palabras simples", async () => {
    vi.spyOn(server, "sendTransaction").mockResolvedValue({ status: "PENDING", hash: "abc" } as never);
    vi.spyOn(server, "getTransaction").mockResolvedValue({ status: rpc.Api.GetTransactionStatus.FAILED } as never);
    await expect(fundDonation(wallet, TRUWAY.demoTreasury, "MxT-AB23CD", "15")).rejects.toThrow("El registro en Truway falló");
  });

  it("si la red no confirma en 40 intentos manda a revisar el panel", async () => {
    vi.spyOn(server, "sendTransaction").mockResolvedValue({ status: "PENDING", hash: "abc" } as never);
    vi.spyOn(server, "getTransaction").mockResolvedValue({ status: rpc.Api.GetTransactionStatus.NOT_FOUND } as never);
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const pending = fundDonation(wallet, TRUWAY.demoTreasury, "MxT-AB23CD", "15");
    const check = expect(pending).rejects.toThrow("Revisa el panel");
    await vi.runAllTimersAsync();
    await check;
  });
});

const line = (paid: bigint) =>
  xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("budget"), val: i128(paid * 2n) }),
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("paid"), val: i128(paid) }),
  ]);
/** Responde `funds` y `line` con lo que la prueba diga, según el método simulado. */
const simulateTreasury = (funds: bigint, withdrawn: bigint | null) =>
  vi.spyOn(server, "simulateTransaction").mockImplementation(async (tx) => {
    const op = (tx as Transaction).operations[0] as unknown as { func: { invokeContract: { functionName: string | Uint8Array } } };
    const name = String(op.func.invokeContract.functionName);
    const retval = name === "funds" ? i128(funds) : withdrawn === null ? xdr.ScVal.scvVoid() : line(withdrawn);
    return { transactionData: {}, result: { retval } } as never;
  });

describe("campaignBalance", () => {
  it("lee funds() simulando, sin firmar", async () => {
    vi.spyOn(server, "simulateTransaction").mockResolvedValue({ transactionData: {}, result: { retval: i128(42n) } } as never);
    expect(await campaignBalance(TRUWAY.demoTreasury, "MxT-AB23CD")).toBe(42n);
  });

  it("si la simulación falla lo dice", async () => {
    vi.spyOn(server, "simulateTransaction").mockResolvedValue({ error: "boom" } as never);
    await expect(campaignBalance(TRUWAY.demoTreasury, "MxT-AB23CD")).rejects.toThrow("No pudimos leer el total");
  });
});

describe("campaignWithdrawn", () => {
  it("lo que ya se pagó de la línea de retiro de la campaña", async () => {
    simulateTreasury(100n, 30n);
    expect(await campaignWithdrawn(TRUWAY.demoTreasury, "MxT-AB23CD")).toBe(30n);
  });

  it("sin línea de retiro todavía no se ha retirado nada", async () => {
    simulateTreasury(100n, null);
    expect(await campaignWithdrawn(TRUWAY.demoTreasury, "MxT-AB23CD")).toBe(0n);
  });
});

describe("campaignTotal", () => {
  it("lo recaudado es lo que hay más lo que ya se retiró: retirar no baja la meta", async () => {
    simulateTreasury(70n, 30n);
    expect(await campaignTotal(TRUWAY.demoTreasury, "MxT-AB23CD")).toBe(100n);
  });

  it("sin retiros es lo que hay en la tesorería", async () => {
    simulateTreasury(42n, null);
    expect(await campaignTotal(TRUWAY.demoTreasury, "MxT-AB23CD")).toBe(42n);
  });

  it("si la simulación falla lo dice", async () => {
    vi.spyOn(server, "simulateTransaction").mockResolvedValue({ error: "boom" } as never);
    await expect(campaignTotal(TRUWAY.demoTreasury, "MxT-AB23CD")).rejects.toThrow("No pudimos leer el total");
  });
});

describe("campaignDonations", () => {
  const event = async (from: string, amount: bigint, at: string, txHash: string, source?: Uint8Array) => ({
    ledgerClosedAt: at,
    txHash,
    value: xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("amount"), val: i128(amount) }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("from"), val: new Address(from).toScVal() }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("source"), val: nativeToScVal(source ?? (await sourceId())) }),
    ]),
  });

  it("junta las páginas, descarta otras fuentes y deja las más nuevas primero", async () => {
    const a = Keypair.random().publicKey();
    const b = Keypair.random().publicKey();
    vi.spyOn(server, "getLatestLedger").mockResolvedValue({ sequence: 500_000 } as never);
    const getEvents = vi.spyOn(server, "getEvents")
      .mockResolvedValueOnce({ events: [await event(a, 10n, "2026-12-05T10:00:00Z", "t1")], cursor: "c1" } as never)
      .mockResolvedValueOnce({ events: [await event(b, 20n, "2026-12-05T10:01:00Z", "t2"), await event(b, 99n, "2026-12-05T10:02:00Z", "t3", new Uint8Array(32))], cursor: "c2" } as never)
      .mockResolvedValueOnce({ events: [], cursor: "c2" } as never);

    const page = await campaignDonations(TRUWAY.demoTreasury, "MxT-AB23CD");
    expect(page.latestLedger).toBe(500_000);
    expect(page.donations).toEqual([
      { from: b, amount: 20n, at: "2026-12-05T10:01:00Z", txHash: "t2" },
      { from: a, amount: 10n, at: "2026-12-05T10:00:00Z", txHash: "t1" },
    ]);
    expect(getEvents.mock.calls[0][0]).toMatchObject({ startLedger: 400_000, limit: 200 });
    expect(getEvents.mock.calls[0][0].filters[0]).toMatchObject({ type: "contract", contractIds: [TRUWAY.demoTreasury] });
    expect(getEvents.mock.calls[1][0]).toMatchObject({ cursor: "c1" });
    expect(getEvents).toHaveBeenCalledTimes(3);
  });

  it("con sinceLedger solo pide lo nuevo", async () => {
    vi.spyOn(server, "getLatestLedger").mockResolvedValue({ sequence: 500_000 } as never);
    const getEvents = vi.spyOn(server, "getEvents").mockResolvedValue({ events: [] } as never);
    const page = await campaignDonations(TRUWAY.demoTreasury, "MxT-AB23CD", 499_990);
    expect(page.donations).toEqual([]);
    expect(getEvents.mock.calls[0][0]).toMatchObject({ startLedger: 499_990 });
  });
});

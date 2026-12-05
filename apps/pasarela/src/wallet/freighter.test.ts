import { Networks } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connectFreighter } from "./freighter";

const api = vi.hoisted(() => ({ requestAccess: vi.fn(), getNetworkDetails: vi.fn(), signTransaction: vi.fn() }));
vi.mock("@stellar/freighter-api", () => api);

const ADDRESS = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";

beforeEach(() => {
  api.requestAccess.mockReset().mockResolvedValue({ address: ADDRESS });
  api.getNetworkDetails.mockReset().mockResolvedValue({ networkPassphrase: Networks.TESTNET });
  api.signTransaction.mockReset();
});

describe("Freighter", () => {
  it("conecta en testnet y firma con la red de pruebas", async () => {
    api.signTransaction.mockResolvedValue({ signedTxXdr: "FIRMADA" });
    const wallet = await connectFreighter();
    expect(wallet).toMatchObject({ kind: "freighter", publicKey: ADDRESS });
    expect(await wallet.sign("XDR")).toBe("FIRMADA");
    expect(api.signTransaction).toHaveBeenCalledWith("XDR", { networkPassphrase: Networks.TESTNET, address: ADDRESS });
  });

  it("nunca conecta una billetera en la red real", async () => {
    api.getNetworkDetails.mockResolvedValue({ networkPassphrase: Networks.PUBLIC });
    await expect(connectFreighter()).rejects.toThrow("red de pruebas (Testnet)");
  });

  it("sin la extensión sugiere la cuenta de prueba", async () => {
    api.requestAccess.mockRejectedValue(new Error("no extension"));
    await expect(connectFreighter()).rejects.toThrow("No encontramos Freighter");
    api.requestAccess.mockResolvedValue({ address: ADDRESS });
    api.getNetworkDetails.mockResolvedValue({ error: "x" });
    await expect(connectFreighter()).rejects.toThrow("No encontramos Freighter");
  });

  it("si la persona no da permiso o no firma, lo dice sin tecnicismos", async () => {
    api.requestAccess.mockResolvedValue({ error: "User declined" });
    await expect(connectFreighter()).rejects.toThrow("No se dio permiso");
    api.requestAccess.mockResolvedValue({ address: ADDRESS });
    api.signTransaction.mockResolvedValue({ error: "rejected" });
    const wallet = await connectFreighter();
    await expect(wallet.sign("XDR")).rejects.toThrow("No se confirmó el pago");
  });
});

import { Networks } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectFreighter } from "./freighter";

const api = vi.hoisted(() => ({ isConnected: vi.fn(), requestAccess: vi.fn(), getNetworkDetails: vi.fn(), signTransaction: vi.fn() }));
vi.mock("@stellar/freighter-api", () => api);

const ADDRESS = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";

beforeEach(() => {
  api.isConnected.mockReset().mockResolvedValue({ isConnected: true });
  api.requestAccess.mockReset().mockResolvedValue({ address: ADDRESS });
  api.getNetworkDetails.mockReset().mockResolvedValue({ networkPassphrase: Networks.TESTNET });
  api.signTransaction.mockReset();
});

afterEach(() => vi.useRealTimers());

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

  it("si Freighter está en la red real, lo dice antes de pedir permiso y explica qué cambiar", async () => {
    api.getNetworkDetails.mockResolvedValue({ networkPassphrase: Networks.PUBLIC });
    await expect(connectFreighter()).rejects.toThrow("Abre Freighter, cambia la red a la red de pruebas (Testnet)");
    expect(api.requestAccess).not.toHaveBeenCalled();
  });

  it("si no puede leer la red antes del permiso, igual pide el permiso y revisa la red después", async () => {
    api.getNetworkDetails.mockResolvedValueOnce({ error: "sin permiso" }).mockResolvedValueOnce({ networkPassphrase: Networks.PUBLIC });
    await expect(connectFreighter()).rejects.toThrow("red de pruebas (Testnet)");
    expect(api.requestAccess).toHaveBeenCalledOnce();
  });

  it("sin la extensión sugiere la cuenta de prueba", async () => {
    api.requestAccess.mockRejectedValue(new Error("no extension"));
    await expect(connectFreighter()).rejects.toThrow("No encontramos Freighter");
    api.requestAccess.mockResolvedValue({ address: ADDRESS });
    api.getNetworkDetails.mockResolvedValue({ error: "x" });
    await expect(connectFreighter()).rejects.toThrow("No encontramos Freighter");
  });

  it("si la extensión no está instalada lo dice y no pide acceso", async () => {
    api.isConnected.mockResolvedValue({ isConnected: false });
    await expect(connectFreighter()).rejects.toThrow("No encontramos Freighter");
    expect(api.requestAccess).not.toHaveBeenCalled();
  });

  it("si Freighter nunca responde, no se queda esperando para siempre", async () => {
    vi.useFakeTimers();
    api.isConnected.mockReturnValue(new Promise(() => undefined));
    const result = expect(connectFreighter()).rejects.toThrow("No encontramos Freighter");
    await vi.advanceTimersByTimeAsync(3_000);
    await result;
  });

  it("si la persona tarda en aprobar el permiso, no dice que Freighter no está instalada", async () => {
    vi.useFakeTimers();
    api.requestAccess.mockReturnValue(new Promise(() => undefined));
    const result = expect(connectFreighter()).rejects.toThrow("Tu billetera no respondió");
    await vi.advanceTimersByTimeAsync(90_000);
    await result;
  });

  it("si la extensión falla al firmar, no muestra su error técnico", async () => {
    api.signTransaction.mockRejectedValue(new Error("Extension context invalidated."));
    const wallet = await connectFreighter();
    await expect(wallet.sign("XDR")).rejects.toThrow("No se confirmó el pago en la billetera.");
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

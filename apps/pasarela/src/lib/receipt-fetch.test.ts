import { afterEach, describe, expect, it, vi } from "vitest";
import { ReceiptError, fetchReceipt } from "./receipt";

// La misma donación real de testnet que usa receipt.test.ts, servida por un Horizon falso.
const HASH = "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04";
const tx = { successful: true, ledger: 6093729, created_at: "2026-12-05T17:38:13Z", source_account: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW", fee_charged: "840085" };
const ops = {
  _embedded: {
    records: [
      {
        type: "invoke_host_function",
        parameters: [
          { type: "Address", value: "AAAAEgAAAAGGofTac+FBAs4d7R+l+U2I1uWKhTpNp8eT0Ux3JbC3Cw==" },
          { type: "Sym", value: "AAAADwAAAARmdW5k" },
          { type: "Address", value: "AAAAEgAAAAAAAAAAGFd0gmCn0AYSiAAFifixLOyt2nmokzfA/b2fRddvltM=" },
          { type: "Bytes", value: "AAAADQAAACAvSHVAj6Eq2XHplxfOFo7Z6dE5t9i01qvQp3nibcGzDw==" },
          { type: "Bytes", value: "AAAADQAAACDQ0ZmwiQatrti/K4ZFO47QcRIxHJxEYMdUXNdAVxaUtA==" },
          { type: "I128", value: "AAAACgAAAAAAAAAAAAAAAADk4cA=" },
        ],
      },
    ],
  },
};

const horizonServing = (status = 200) =>
  vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith("/operations") ? ops : tx), { status }));

afterEach(() => vi.unstubAllGlobals());

describe("fetchReceipt", () => {
  it("lee la transacción y sus operaciones de Horizon", async () => {
    const fetchMock = horizonServing();
    vi.stubGlobal("fetch", fetchMock);
    const receipt = await fetchReceipt(HASH.toUpperCase());
    expect(receipt).toMatchObject({ hash: HASH, amount: 15_000_000n, ledger: 6093729 });
    expect(fetchMock).toHaveBeenCalledWith(`https://horizon-testnet.stellar.org/transactions/${HASH}`);
    expect(fetchMock).toHaveBeenCalledWith(`https://horizon-testnet.stellar.org/transactions/${HASH}/operations`);
  });

  it("rechaza un código que no es un hash, sin consultar la red", async () => {
    const fetchMock = horizonServing();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchReceipt("abc")).rejects.toThrow("no es válido");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explica cada error de red con una frase clara", async () => {
    vi.stubGlobal("fetch", horizonServing(404));
    await expect(fetchReceipt(HASH)).rejects.toThrow("No encontramos esa transacción");
    vi.stubGlobal("fetch", horizonServing(503));
    await expect(fetchReceipt(HASH)).rejects.toThrow("no respondió bien");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(fetchReceipt(HASH)).rejects.toBeInstanceOf(ReceiptError);
  });
});

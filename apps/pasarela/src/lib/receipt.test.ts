import { describe, expect, it } from "vitest";
import { ReceiptError, isTxHash, parseReceipt } from "./receipt";

// Transacción real de testnet: una donación de 1,5 dólares digitales (`fund` de la tesorería).
const HASH = "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04";
const DONOR = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";

const tx = { successful: true, ledger: 6093729, created_at: "2026-12-05T17:38:13Z", source_account: DONOR, fee_charged: "840085" };
const fundOp = {
  type: "invoke_host_function",
  parameters: [
    { type: "Address", value: "AAAAEgAAAAGGofTac+FBAs4d7R+l+U2I1uWKhTpNp8eT0Ux3JbC3Cw==" },
    { type: "Sym", value: "AAAADwAAAARmdW5k" },
    { type: "Address", value: "AAAAEgAAAAAAAAAAGFd0gmCn0AYSiAAFifixLOyt2nmokzfA/b2fRddvltM=" },
    { type: "Bytes", value: "AAAADQAAACAvSHVAj6Eq2XHplxfOFo7Z6dE5t9i01qvQp3nibcGzDw==" },
    { type: "Bytes", value: "AAAADQAAACDQ0ZmwiQatrti/K4ZFO47QcRIxHJxEYMdUXNdAVxaUtA==" },
    { type: "I128", value: "AAAACgAAAAAAAAAAAAAAAADk4cA=" },
  ],
};

describe("isTxHash", () => {
  it("acepta 64 caracteres hexadecimales", () => {
    expect(isTxHash(HASH)).toBe(true);
  });
  it("rechaza lo que no es un hash", () => {
    expect(isTxHash("")).toBe(false);
    expect(isTxHash("abc")).toBe(false);
    expect(isTxHash(`${HASH.slice(0, 63)}z`)).toBe(false);
  });
});

describe("parseReceipt", () => {
  it("lee una donación registrada en Truway", () => {
    expect(parseReceipt(HASH, tx, [fundOp])).toEqual({
      hash: HASH,
      at: "2026-12-05T17:38:13Z",
      ledger: 6093729,
      from: DONOR,
      treasury: TREASURY,
      amount: 15_000_000n,
      networkFee: 840085n,
    });
  });

  it("explica que una transacción fallida no es una donación", () => {
    expect(() => parseReceipt(HASH, { ...tx, successful: false }, [fundOp])).toThrow(/no se completó/);
  });

  it("explica que una transacción que no llama a fund no es una donación de Truway", () => {
    const pago = { type: "payment" };
    expect(() => parseReceipt(HASH, tx, [pago])).toThrow(ReceiptError);
    expect(() => parseReceipt(HASH, tx, [pago])).toThrow(/no es una donación registrada en Truway/);
  });

  it("rechaza otra función del contrato", () => {
    const otra = { ...fundOp, parameters: [fundOp.parameters[0], { type: "Sym", value: "AAAADwAAAAh3aXRoZHJhdw==" }, ...fundOp.parameters.slice(2)] };
    expect(() => parseReceipt(HASH, tx, [otra])).toThrow(/no es una donación registrada en Truway/);
  });

  it("rechaza parámetros que no tienen la forma de fund", () => {
    expect(() => parseReceipt(HASH, tx, [{ ...fundOp, parameters: fundOp.parameters.slice(0, 3) }])).toThrow(/no es una donación registrada en Truway/);
  });
});

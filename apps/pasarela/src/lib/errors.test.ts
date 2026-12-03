import { describe, expect, it } from "vitest";
import { friendlyError, resultCodes } from "./errors";

const horizonError = (ops: string[], tx = "tx_failed") => ({
  response: { data: { extras: { result_codes: { transaction: tx, operations: ops } } } },
});

describe("errores en lenguaje claro", () => {
  it("lee los códigos de Horizon", () => {
    expect(resultCodes(horizonError(["op_underfunded"]))).toEqual(["op_underfunded", "tx_failed"]);
  });
  it("traduce el código de la operación primero", () => {
    expect(friendlyError(horizonError(["op_underfunded"]))).toMatch(/saldo/);
  });
  it("nunca muestra códigos técnicos", () => {
    expect(friendlyError(new Error("boom"))).not.toMatch(/op_|tx_/);
  });
});

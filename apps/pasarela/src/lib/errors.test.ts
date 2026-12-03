import { describe, expect, it } from "vitest";
import { friendlyError, resultCodes, userMessage } from "./errors";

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
  it("muestra los mensajes propios y esconde los técnicos del navegador", () => {
    expect(userMessage(new Error("No te alcanza el saldo."))).toBe("No te alcanza el saldo.");
    expect(userMessage(new TypeError("Cannot read properties of undefined (reading 'digest')"))).not.toMatch(/Cannot|undefined/);
    expect(userMessage(horizonError(["op_underfunded"]))).toMatch(/saldo/);
  });

  it("nunca muestra códigos técnicos", () => {
    expect(friendlyError(new Error("boom"))).not.toMatch(/op_|tx_/);
  });
});

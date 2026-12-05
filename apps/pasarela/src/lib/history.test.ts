import { describe, expect, it } from "vitest";
import { olderDonations } from "./history";

const d = (amount: bigint) => ({ from: "G", amount, at: "2026-12-05T10:00:00Z", txHash: String(amount) });

describe("donaciones más viejas que la lista", () => {
  it("es lo que el contrato tiene y la lista no muestra", () => {
    expect(olderDonations(100n, [d(30n), d(20n)])).toBe(50n);
  });

  it("si la lista está completa no hay nada más viejo", () => {
    expect(olderDonations(50n, [d(30n), d(20n)])).toBe(0n);
    expect(olderDonations(0n, [])).toBe(0n);
  });

  it("si la lista va adelantada al total (lecturas en distinto ledger) no da negativo", () => {
    expect(olderDonations(30n, [d(30n), d(20n)])).toBe(0n);
  });
});

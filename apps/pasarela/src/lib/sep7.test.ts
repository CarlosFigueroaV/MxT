import { describe, expect, it } from "vitest";
import { payUri } from "./sep7";

const charge = {
  v: 1 as const,
  to: "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH",
  asset: "USDC" as const,
  amount: "10.17",
  memo: "MxT-AB23CD",
  merchant: "Café",
  title: "2 cafés",
};

describe("URI SEP-7", () => {
  it("lleva destino, monto, USDC, memo y red", () => {
    const uri = payUri(charge);
    expect(uri.startsWith("web+stellar:pay?destination=GBGS")).toBe(true);
    expect(uri).toContain("amount=10.17");
    expect(uri).toContain("asset_code=USDC");
    expect(uri).toContain("memo=MxT-AB23CD&memo_type=MEMO_TEXT");
    expect(uri).toContain("network_passphrase=Test%20SDF%20Network%20%3B%20September%202015");
  });

  it("en XLM no manda emisor", () => {
    expect(payUri({ ...charge, asset: "XLM" })).not.toContain("asset_code");
  });
});

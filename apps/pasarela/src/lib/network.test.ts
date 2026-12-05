import { Asset, Networks } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { ASSETS, NETWORK, USDC_ISSUER, horizon, isAssetId } from "./network";

describe("red de pruebas", () => {
  it("usa solo testnet", () => {
    expect(NETWORK.passphrase).toBe(Networks.TESTNET);
    expect(NETWORK.horizonUrl).toContain("testnet");
    expect(NETWORK.explorerTx("abc")).toBe("https://stellar.expert/explorer/testnet/tx/abc");
    expect(NETWORK.explorerAccount("GABC")).toBe("https://stellar.expert/explorer/testnet/account/GABC");
  });

  it("las monedas tienen nombre para personas y activo de Stellar", () => {
    expect(ASSETS.USDC.name).toBe("Dólares digitales");
    expect(ASSETS.USDC.asset()).toEqual(new Asset("USDC", USDC_ISSUER));
    expect(ASSETS.XLM.asset().isNative()).toBe(true);
  });

  it("solo acepta USDC y XLM", () => {
    expect(isAssetId("USDC")).toBe(true);
    expect(isAssetId("XLM")).toBe(true);
    expect(isAssetId("BTC")).toBe(false);
    expect(isAssetId(undefined)).toBe(false);
  });

  it("comparte un solo cliente de Horizon", () => {
    expect(horizon()).toBe(horizon());
  });
});

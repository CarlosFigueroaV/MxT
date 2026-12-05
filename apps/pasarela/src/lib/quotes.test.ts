import { Asset } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { USDC_ISSUER } from "./network";
import { quote } from "./quotes";

const records = vi.hoisted(() => ({ value: [] as unknown[] }));
const strictReceivePaths = vi.hoisted(() => vi.fn());

vi.mock("./network", async (importOriginal) => {
  const original = await importOriginal<typeof import("./network")>();
  return {
    ...original,
    horizon: () => ({
      strictReceivePaths: (...args: unknown[]) => {
        strictReceivePaths(...args);
        return { call: async () => ({ records: records.value }) };
      },
    }),
  };
});

beforeEach(() => {
  records.value = [];
  strictReceivePaths.mockReset();
});

describe("cotización", () => {
  it("misma moneda: va directo, sin margen ni consulta", async () => {
    const q = await quote("USDC", "USDC", "14.54");
    expect(q).toMatchObject({ send: "USDC", sendAmount: "14.54", sendMax: "14.54", dest: "USDC", destAmount: "14.54", path: [] });
    expect(strictReceivePaths).not.toHaveBeenCalled();
  });

  it("elige la ruta más barata y firma hasta un 1 % más", async () => {
    records.value = [
      { source_amount: "110.0000000", path: [] },
      { source_amount: "100.0000000", path: [{ asset_type: "native" }, { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC_ISSUER }] },
    ];
    const q = await quote("XLM", "USDC", "14.54");
    expect(strictReceivePaths).toHaveBeenCalledWith([Asset.native()], new Asset("USDC", USDC_ISSUER), "14.54");
    expect(q?.sendAmount).toBe("100.0000000");
    expect(q?.sendMax).toBe("101");
    expect(q?.path).toEqual([Asset.native(), new Asset("USDC", USDC_ISSUER)]);
  });

  it("sin rutas en el mercado devuelve null", async () => {
    expect(await quote("XLM", "USDC", "14.54")).toBeNull();
  });
});

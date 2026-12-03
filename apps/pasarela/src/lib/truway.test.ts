import { describe, expect, it } from "vitest";
import { projectId, sha256, sourceId } from "./truway";

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

describe("identificadores de Truway", () => {
  it("SHA-256 estándar", async () => {
    expect(hex(await sha256("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("la misma campaña siempre da el mismo proyecto y campañas distintas no chocan", async () => {
    expect(hex(await projectId("MxT-AB23CD"))).toBe(hex(await projectId("MxT-AB23CD")));
    expect(hex(await projectId("MxT-AB23CD"))).not.toBe(hex(await projectId("MxT-ZZ99ZZ")));
    expect(await projectId("x")).toHaveLength(32);
  });

  it("la fuente de las donaciones es fija", async () => {
    expect(hex(await sourceId())).toBe(hex(await sha256("donaciones-mxt")));
  });
});

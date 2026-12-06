// @vitest-environment happy-dom
import { Account, Keypair, Transaction } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Wallet } from "../wallet/types";
import { TRUWAY } from "./truway";
import {
  rememberTreasury,
  treasuryFor,
  decodeCampaignValue,
  encodeCampaignValue,
  loadFoundation,
  localFoundation,
  rememberCountry,
  rememberName,
  publishFoundation,
  RETRY,
  readFoundation,
  rememberCampaign,
} from "./foundation";

const KEY = Keypair.random().publicKey();
const OTHER = Keypair.random().publicKey();

const chain = vi.hoisted(() => ({ data: {} as Record<string, string>, submitted: [] as unknown[], fail: false, failTimes: 0, log: [] as string[] }));
vi.mock("./network", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./network")>()),
  horizon: () => ({
    loadAccount: async (id: string) => {
      chain.log.push("load");
      return Object.assign(new Account(id, "5"), { data_attr: chain.data });
    },
    submitTransaction: async (tx: unknown) => {
      if (chain.fail) throw new Error("sin red");
      if (chain.failTimes > 0) {
        chain.failTimes--;
        throw new Error("tx_bad_seq");
      }
      await new Promise((r) => setTimeout(r, 5));
      chain.log.push("submit");
      chain.submitted.push(tx);
      return { hash: "h", ledger: 1 };
    },
  }),
}));

const sign = vi.fn(async (xdr: string) => xdr);
const wallet: Wallet = { kind: "demo", publicKey: KEY, sign };
const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const campaign = (n: number, extra: Record<string, unknown> = {}) => ({ id: `MxT-AB23C${n}`, goal: "5000000", title: `Causa ${n}`, at: 1_700_000_000_000 + n * 1000, ...extra });
const ops = () => (chain.submitted[0] as Transaction).operations as unknown as { type: string; name: string; value: Buffer | null }[];

beforeEach(() => {
  localStorage.clear();
  chain.data = {};
  chain.submitted = [];
  chain.fail = false;
  chain.failTimes = 0;
  chain.log = [];
  RETRY.delayMs = 0;
  sign.mockClear();
});

describe("valor de una campaña en la cuenta (máximo 64 bytes)", () => {
  it("ida y vuelta con meta, y sin meta", () => {
    expect(decodeCampaignValue(encodeCampaignValue({ goal: "5000000", title: "Útiles 2027", at: 1_700_000_000_000 }))).toEqual({ goal: "5000000", title: "Útiles 2027", at: 1_700_000_000_000 });
    expect(decodeCampaignValue(encodeCampaignValue({ title: "Sin meta", at: 1_700_000_000_000 }))).toEqual({ title: "Sin meta", at: 1_700_000_000_000 });
  });

  it("nunca pasa de 64 bytes ni corta una letra con tilde a la mitad", () => {
    const value = encodeCampaignValue({ goal: "999999999999", title: "ñ".repeat(80), at: 1_700_000_000_000 });
    expect(new TextEncoder().encode(value).length).toBeLessThanOrEqual(64);
    expect(value).not.toContain("�");
    expect(decodeCampaignValue(value)?.title).toMatch(/^ñ+$/);
  });

  it("un valor dañado se ignora", () => {
    for (const bad of ["", "hola", "x|y", "zz|abc|titulo", "1|0123|t"]) expect(decodeCampaignValue(bad)).toBeNull();
  });
});

describe("tesorería propia de la fundación", () => {
  const OWN = "CDMFCWRNCSLMR7O2WPDBDITI7CHI5255VUESJ2Y5OATZ2DE4NO7TNMTM";
  const CREATED_AT = 1_700_000_000_000;
  const written = () => Object.fromEntries(ops().map((o) => [o.name, o.value ? new TextDecoder().decode(o.value) : undefined]));

  it("se recuerda en este navegador junto con cuándo se creó", () => {
    rememberTreasury(KEY, OWN, CREATED_AT);
    expect(localFoundation(KEY)).toMatchObject({ treasury: OWN, treasuryAt: CREATED_AT });
  });

  it("un valor que no es un contrato se ignora", () => {
    rememberTreasury(KEY, "no-es-un-contrato", CREATED_AT);
    expect(localFoundation(KEY).treasury).toBeUndefined();
  });

  it("se escribe en la cuenta: la dirección y la fecha en base 36", async () => {
    await publishFoundation(wallet, { name: "Luz", treasury: OWN, treasuryAt: CREATED_AT, campaigns: [] });
    expect(written()["mxt:treasury"]).toBe(OWN);
    expect(written()["mxt:tre-at"]).toBe((CREATED_AT / 1000).toString(36));
  });

  it("se lee de la cuenta, y lo dañado se ignora", async () => {
    chain.data = { "mxt:treasury": b64(OWN), "mxt:tre-at": b64((CREATED_AT / 1000).toString(36)) };
    expect(await readFoundation(KEY)).toMatchObject({ treasury: OWN, treasuryAt: CREATED_AT });
    chain.data = { "mxt:treasury": b64("hola"), "mxt:tre-at": b64("!!") };
    expect((await readFoundation(KEY)).treasury).toBeUndefined();
  });

  it("las campañas nuevas usan la tesorería propia y las anteriores siguen en la de demostración", () => {
    const own = { treasury: OWN, treasuryAt: 2_000 };
    expect(treasuryFor(own, { at: 3_000 })).toBe(OWN);
    expect(treasuryFor(own, { at: 1_000 })).toBe(TRUWAY.demoTreasury);
    expect(treasuryFor({}, { at: 3_000 })).toBe(TRUWAY.demoTreasury);
  });

  it("al abrir la fundación, la tesorería recordada que falta en la cuenta se sube", async () => {
    rememberTreasury(KEY, OWN, CREATED_AT);
    const opened = await loadFoundation(wallet);
    expect(opened).toMatchObject({ treasury: OWN, treasuryAt: CREATED_AT });
    expect(written()["mxt:treasury"]).toBe(OWN);
  });
});

describe("campañas recordadas en este navegador, por fundación", () => {
  it("cada fundación tiene las suyas", () => {
    rememberCampaign(KEY, "Fundación Luz", campaign(1));
    rememberCampaign(OTHER, "Manos Unidas", campaign(2));
    expect(localFoundation(KEY)).toEqual({ name: "Fundación Luz", campaigns: [campaign(1)] });
    expect(localFoundation(OTHER).name).toBe("Manos Unidas");
  });

  it("la más nueva va primero y una campaña repetida no se duplica", () => {
    rememberCampaign(KEY, "Luz", campaign(1));
    rememberCampaign(KEY, "Luz", campaign(2));
    rememberCampaign(KEY, "Luz", campaign(1, { title: "Editada" }));
    expect(localFoundation(KEY).campaigns.map((c) => c.id)).toEqual(["MxT-AB23C2", "MxT-AB23C1"]);
    expect(localFoundation(KEY).campaigns[1].title).toBe("Editada");
  });

  it("el nombre de la fundación se guarda sin tocar sus campañas", () => {
    rememberCampaign(KEY, "", campaign(1));
    rememberName(KEY, "  Fundación Luz  ");
    expect(localFoundation(KEY)).toEqual({ name: "Fundación Luz", campaigns: [campaign(1)] });
  });

  it("un nombre vacío no borra el que ya había", () => {
    rememberName(KEY, "Fundación Luz");
    rememberName(KEY, "   ");
    expect(localFoundation(KEY).name).toBe("Fundación Luz");
  });

  it("sin nada guardado, o con datos dañados, devuelve una fundación vacía", () => {
    expect(localFoundation(KEY)).toEqual({ name: "", campaigns: [] });
    localStorage.setItem(`mxt.fundacion.${KEY}`, "{no es json");
    expect(localFoundation(KEY)).toEqual({ name: "", campaigns: [] });
    localStorage.setItem(`mxt.fundacion.${KEY}`, JSON.stringify({ name: 5, campaigns: [{ id: "<script>", title: "x", at: 1 }, "x"] }));
    expect(localFoundation(KEY)).toEqual({ name: "", campaigns: [] });
  });

  it("guarda como máximo 30 campañas", () => {
    for (let i = 0; i < 40; i++) rememberCampaign(KEY, "Luz", { id: `MxT-AAAA${String(i).padStart(2, "0")}`, title: "t", at: i });
    expect(localFoundation(KEY).campaigns.length).toBeLessThanOrEqual(30);
  });

  it("si el navegador bloquea el almacenamiento no rompe nada", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } });
    expect(() => rememberCampaign(KEY, "Luz", campaign(1))).not.toThrow();
    expect(localFoundation(KEY)).toEqual({ name: "", campaigns: [] });
    vi.unstubAllGlobals();
  });
});

describe("el país de la fundación", () => {
  it("se guarda en este navegador sin tocar el nombre ni las campañas, y las campañas nuevas no lo borran", () => {
    rememberCampaign(KEY, "Luz", campaign(1));
    rememberCountry(KEY, "CO");
    rememberCampaign(KEY, "Luz", campaign(2));
    expect(localFoundation(KEY)).toMatchObject({ name: "Luz", country: "CO" });
    expect(localFoundation(KEY).campaigns).toHaveLength(2);
  });

  it("solo acepta un código de dos letras mayúsculas", () => {
    for (const bad of ["", "col", "C0", "COL", "<s>"]) rememberCountry(KEY, bad);
    expect(localFoundation(KEY).country).toBeUndefined();
  });

  it("se publica en la cuenta junto al nombre", async () => {
    await publishFoundation(wallet, { name: "Fundación Luz", country: "CO", campaigns: [campaign(1)] });
    expect(ops().map((o) => o.name)).toEqual(["mxt:name", "mxt:country", "c:MxT-AB23C1"]);
    expect(new TextDecoder().decode(ops()[1].value!)).toBe("CO");
  });

  it("se lee de la cuenta, y un valor raro se descarta", async () => {
    chain.data = { "mxt:name": b64("Luz"), "mxt:country": b64("CO") };
    expect((await readFoundation(KEY)).country).toBe("CO");
    chain.data = { "mxt:name": b64("Luz"), "mxt:country": b64("colombia") };
    expect((await readFoundation(KEY)).country).toBeUndefined();
  });

  it("desde otro equipo se recupera de la cuenta", async () => {
    chain.data = { "mxt:name": b64("Luz"), "mxt:country": b64("MX") };
    expect((await loadFoundation(wallet)).country).toBe("MX");
    expect(localFoundation(KEY).country).toBe("MX");
  });

  it("si solo está en este navegador, se sube a la cuenta", async () => {
    rememberName(KEY, "Luz");
    rememberCountry(KEY, "CO");
    await loadFoundation(wallet);
    expect(ops().map((o) => o.name)).toContain("mxt:country");
  });
});

describe("guardar y leer la fundación en su cuenta de la red", () => {
  it("escribe el nombre y cada campaña como datos de la cuenta, firmados por la cuenta", async () => {
    await publishFoundation(wallet, { name: "Fundación Luz", campaigns: [campaign(1), campaign(2, { goal: undefined })] });
    expect(sign).toHaveBeenCalledOnce();
    expect(ops().map((o) => o.type)).toEqual(["manageData", "manageData", "manageData"]);
    expect(ops().map((o) => o.name)).toEqual(["mxt:name", "c:MxT-AB23C1", "c:MxT-AB23C2"]);
    expect(new TextDecoder().decode(ops()[0].value!)).toBe("Fundación Luz");
  });

  it("lee de la cuenta el nombre y las campañas, y descarta lo que no es nuestro", async () => {
    chain.data = {
      "mxt:name": b64("Fundación Luz"),
      "c:MxT-AB23C1": b64(encodeCampaignValue({ goal: "5000000", title: "Útiles", at: 1_700_000_001_000 })),
      "c:<script>": b64("1|2|x"),
      "c:MxT-AB23C2": b64("dañado"),
      otra: b64("cosa"),
    };
    expect(await readFoundation(KEY)).toEqual({ name: "Fundación Luz", campaigns: [{ id: "MxT-AB23C1", goal: "5000000", title: "Útiles", at: 1_700_000_001_000 }] });
  });

  it("una cuenta sin datos devuelve una fundación vacía", async () => {
    expect(await readFoundation(KEY)).toEqual({ name: "", campaigns: [] });
  });
});

describe("escrituras seguidas a la cuenta (el número de secuencia no puede chocar)", () => {
  it("dos publicaciones a la vez se hacen una tras otra", async () => {
    await Promise.all([
      publishFoundation(wallet, { name: "Luz", campaigns: [] }),
      publishFoundation(wallet, { name: "", campaigns: [campaign(1)] }),
    ]);
    expect(chain.log).toEqual(["load", "submit", "load", "submit"]);
  });

  it("si la red la rechaza una vez, la reintenta", async () => {
    chain.failTimes = 1;
    await publishFoundation(wallet, { name: "Luz", campaigns: [] });
    expect(chain.submitted).toHaveLength(1);
  });

  it("si sigue fallando, avisa del error tras los intentos", async () => {
    chain.fail = true;
    await expect(publishFoundation(wallet, { name: "Luz", campaigns: [] })).rejects.toThrow("sin red");
  });

  it("un fallo no deja trabada la cola: la siguiente publicación sí sale", async () => {
    chain.fail = true;
    await expect(publishFoundation(wallet, { name: "Luz", campaigns: [] })).rejects.toThrow();
    chain.fail = false;
    await publishFoundation(wallet, { name: "Luz", campaigns: [] });
    expect(chain.submitted).toHaveLength(1);
  });
});

describe("abrir la fundación: junta lo de la red con lo de este navegador", () => {
  it("desde otro equipo (nada local) recupera todo lo que está en la cuenta, la más nueva primero", async () => {
    chain.data = {
      "mxt:name": b64("Fundación Luz"),
      "c:MxT-AB23C1": b64(encodeCampaignValue({ title: "Vieja", at: 1_700_000_001_000 })),
      "c:MxT-AB23C2": b64(encodeCampaignValue({ title: "Nueva", at: 1_700_000_002_000 })),
    };
    const foundation = await loadFoundation(wallet);
    expect(foundation.name).toBe("Fundación Luz");
    expect(foundation.campaigns.map((c) => c.title)).toEqual(["Nueva", "Vieja"]);
    expect(chain.submitted).toHaveLength(0);
  });

  it("si una campaña solo está en este navegador (la red falló al crearla), la sube a la cuenta", async () => {
    rememberCampaign(KEY, "Fundación Luz", campaign(1));
    const foundation = await loadFoundation(wallet);
    expect(foundation.campaigns.map((c) => c.id)).toEqual(["MxT-AB23C1"]);
    expect(ops().map((o) => o.name)).toEqual(["mxt:name", "c:MxT-AB23C1"]);
  });

  it("si subirla falla igual muestra lo que hay", async () => {
    rememberCampaign(KEY, "Fundación Luz", campaign(1));
    chain.fail = true;
    expect((await loadFoundation(wallet)).campaigns).toHaveLength(1);
  });

  it("lo recuperado de la red queda recordado en este navegador", async () => {
    chain.data = { "mxt:name": b64("Luz"), "c:MxT-AB23C1": b64(encodeCampaignValue({ title: "Útiles", at: 1_700_000_001_000 })) };
    await loadFoundation(wallet);
    expect(localFoundation(KEY).campaigns.map((c) => c.id)).toEqual(["MxT-AB23C1"]);
  });
});

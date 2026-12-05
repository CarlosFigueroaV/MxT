// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveDonation } from "../lib/my-donations";
import { ReceiptError } from "../lib/receipt";
import { inicio } from "./inicio";
import { panel } from "./panel";
import { recibo } from "./recibo";

const live = vi.hoisted(() => vi.fn());
vi.mock("../ui/campaign-live", () => ({ campaignLive: live }));
const fetchReceipt = vi.hoisted(() => vi.fn());
vi.mock("../lib/receipt", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/receipt")>()), fetchReceipt }));
vi.mock("../lib/rates", () => ({ copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));

const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const HASH = "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04";
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  live.mockReset().mockImplementation(() => document.createElement("section"));
  fetchReceipt.mockReset();
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    unobserve() {}
  });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("panel público", () => {
  it("muestra la campaña con su meta y el enlace a la tesorería", () => {
    const el = panel(TREASURY, "MxT-AB23CD", "5000000");
    expect(el.querySelector("h1")!.textContent).toBe("Donaciones de la campaña");
    expect(live).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD", "5000000", { charts: true });
    expect(el.querySelector(".contract-note a")!.getAttribute("href")).toContain(TREASURY);
  });

  it("sin meta es una campaña sin límite", () => {
    panel(TREASURY, "MxT-AB23CD", "");
    expect(live).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD", undefined, { charts: true });
  });

  it("rechaza tesorerías, campañas o metas manipuladas", () => {
    for (const [t, c, g] of [["GABC", "MxT-AB23CD", ""], [TREASURY, "<script>", ""], [TREASURY, "MxT-AB23CD", "-5"]]) {
      expect(panel(t, c, g).querySelector("h1")!.textContent).toBe("Este panel no existe");
    }
    expect(live).not.toHaveBeenCalled();
  });
});

describe("portada", () => {
  it("explica la pasarela y lleva a recibir donaciones", () => {
    const el = inicio();
    expect(el.textContent).toContain("Truway Pay");
    expect(el.querySelector('a[href="#/cobrar"]')).not.toBeNull();
  });

  it("sin donaciones guardadas no muestra el bloque Mis donaciones", () => {
    localStorage.clear();
    expect(inicio().textContent).not.toContain("Mis donaciones");
    expect(inicio().querySelector(".mine-link")).toBeNull();
  });

  it("con donaciones guardadas, un botón de la cabecera baja hasta ellas y lleva el foco allí", () => {
    localStorage.clear();
    const at = new Date().toISOString();
    saveDonation({ hash: HASH, label: "$50.000", foundation: "Fundación Luz", cause: "", at, panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    saveDonation({ hash: HASH.replace(/^c/, "d"), label: "$20.000", foundation: "Manos Unidas", cause: "", at, panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    const el = inicio();
    document.body.append(el);
    const block = el.querySelector<HTMLElement>("#mis-donaciones")!;
    block.scrollIntoView = vi.fn();
    const link = el.querySelector<HTMLButtonElement>("header .mine-link")!;
    expect(link.textContent).toBe("Mis donaciones (2)");
    link.click();
    expect(block.scrollIntoView).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(block);
    el.remove();
    localStorage.clear();
  });

  it("al volver, muestra las donaciones guardadas arriba, antes de explicar cómo funciona", () => {
    localStorage.clear();
    saveDonation({ hash: HASH, label: "$50.000", foundation: "Fundación Luz", cause: "Útiles 2027", at: new Date().toISOString(), panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    const el = inicio();
    const mine = el.querySelector(".saved-donations")!;
    expect(mine.textContent).toContain("Fundación Luz");
    expect(mine.querySelector(`a[href="#/recibo/${HASH}"]`)).not.toBeNull();
    const how = el.querySelector("#como")!;
    expect(mine.compareDocumentPosition(how) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    localStorage.clear();
  });
});

describe("comprobante", () => {
  it("muestra la donación en pesos con enlaces para verificar", async () => {
    fetchReceipt.mockResolvedValue({
      hash: HASH,
      at: "2026-12-05T17:38:13Z",
      ledger: 6093729,
      from: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW",
      treasury: TREASURY,
      amount: 15_000_000n,
      networkFee: 840085n,
    });
    const el = recibo(HASH);
    document.body.append(el);
    expect(el.textContent).toContain("Buscando tu donación");
    await flush();
    expect(el.textContent).toContain("Tu donación quedó registrada en Truway");
    expect(el.querySelector(".amount")!.textContent).toBe("$6.000");
    expect(el.textContent).toContain("#6093729");
    expect(el.querySelector(`a[href$="${HASH}"]`)).not.toBeNull();
  });

  it("copia el enlace del comprobante o explica cómo hacerlo", async () => {
    fetchReceipt.mockResolvedValue({ hash: HASH, at: "2026-12-05T17:38:13Z", ledger: 1, from: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW", treasury: TREASURY, amount: 1n, networkFee: 1n });
    const el = recibo(HASH);
    document.body.append(el);
    await flush();
    const button = [...el.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Copiar"))!;
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => undefined) } });
    button.click();
    await flush();
    expect(button.textContent).toBe("¡Enlace copiado!");
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("http"))) } });
    button.click();
    await flush();
    expect(button.textContent).toContain("barra del navegador");
  });

  it("explica por qué no hay comprobante", async () => {
    fetchReceipt.mockRejectedValue(new ReceiptError("No encontramos esa transacción en la red de pruebas."));
    const el = recibo(HASH);
    document.body.append(el);
    await flush();
    expect(el.querySelector("h1")!.textContent).toBe("No encontramos este comprobante");
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("No encontramos esa transacción");
  });

  it("un error técnico no se muestra tal cual", async () => {
    fetchReceipt.mockRejectedValue(new TypeError("Cannot read properties of undefined"));
    const el = recibo(HASH);
    document.body.append(el);
    await flush();
    expect(el.textContent).not.toContain("Cannot read");
    expect(el.textContent).toContain("No pudimos leer el comprobante");
  });
});

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveDonation } from "../lib/my-donations";
import { ReceiptError } from "../lib/receipt";
import { inicio } from "./inicio";
import { misDonaciones } from "./mis-donaciones";
import { panel } from "./panel";
import { recibo } from "./recibo";

const live = vi.hoisted(() => vi.fn());
vi.mock("../ui/campaign-live", () => ({ campaignLive: live }));
const fetchReceipt = vi.hoisted(() => vi.fn());
vi.mock("../lib/receipt", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/receipt")>()), fetchReceipt }));
vi.mock("../lib/rates", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/rates")>()), copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));

const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const HASH = "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04";
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  live.mockReset().mockImplementation(() => document.createElement("section"));
  fetchReceipt.mockReset();
  localStorage.clear();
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
    expect(el.querySelector('a[href="#/ingresar/cobrar"]')).not.toBeNull();
  });

  it("la cabecera no lleva el letrero amarillo de red de pruebas", () => {
    expect(inicio().querySelector("header .badge-testnet")).toBeNull();
    expect(inicio().querySelector("header")!.textContent).not.toContain("Red de pruebas");
  });

  it("la cabecera solo lleva el botón Ingresar, también con donaciones guardadas", () => {
    localStorage.clear();
    const at = new Date().toISOString();
    saveDonation({ hash: HASH, label: "$50.000", foundation: "Fundación Luz", cause: "Útiles 2027", at, panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    const el = inicio();
    const actions = [...el.querySelectorAll<HTMLAnchorElement>("header .top-actions a")];
    expect(actions.map((a) => a.textContent)).toEqual(["Ingresar"]);
    // La portada no muestra la lista: ni el bloque ni los datos de la donación.
    expect(el.querySelector(".saved-donations")).toBeNull();
    expect(el.textContent).not.toContain("Fundación Luz");
    localStorage.clear();
  });
});

describe("botones de la portada hacia el login", () => {
  const cta = () => inicio().querySelector<HTMLAnchorElement>(".ctas .btn-dark")!;
  const login = () => inicio().querySelector<HTMLAnchorElement>("header .foundation-link")!;

  it("sin cuenta, Ingresar abre el login y Recibir donaciones pasa por entrar o crear la fundación", () => {
    localStorage.clear();
    expect(login().textContent).toBe("Ingresar");
    expect(login().getAttribute("href")).toBe("#/ingresar");
    expect(cta().textContent).toContain("Recibir donaciones");
    expect(cta().getAttribute("href")).toBe("#/ingresar/cobrar");
  });

  it("con una sesión guardada en el navegador sigue mostrando Ingresar y Recibir donaciones sigue pidiendo el login", () => {
    localStorage.clear();
    localStorage.setItem("mxt.demo.cobrar", "S");
    expect(login().textContent).toBe("Ingresar");
    expect(login().getAttribute("href")).toBe("#/ingresar");
    expect(cta().getAttribute("href")).toBe("#/ingresar/cobrar");
    localStorage.clear();
  });
});

describe("pantalla Mis donaciones", () => {
  it("lista las donaciones guardadas con su comprobante y vuelve a la portada", () => {
    localStorage.clear();
    saveDonation({ hash: HASH, label: "$50.000", foundation: "Fundación Luz", cause: "Útiles 2027", at: new Date().toISOString(), panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    const el = misDonaciones();
    expect(el.querySelector("h1")!.textContent).toBe("Mis donaciones");
    expect(el.querySelector('a[href="#/"]')).not.toBeNull();
    expect(el.textContent).toContain("Fundación Luz");
    expect(el.querySelector(`a[href="#/recibo/${HASH}"]`)).not.toBeNull();
    localStorage.clear();
  });

  it("sin donaciones lo explica y ofrece volver a empezar", () => {
    localStorage.clear();
    const el = misDonaciones();
    expect(el.querySelector("h1")!.textContent).toBe("Mis donaciones");
    expect(el.textContent).toContain("Todavía no has donado desde este navegador");
    expect(el.querySelector(".saved-list")).toBeNull();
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

  it("si la donación se hizo desde este navegador, muestra el monto real pagado, no el recalculado con la tasa de hoy", async () => {
    // El contrato solo guarda USDC; si se pagó vía Pollar con una tasa interna distinta a la TRM
    // oficial del día, recalcular con la tasa de hoy da un número que no corresponde a lo pagado
    // (bug real: 22,80 USDC con TRM de hoy mostraba $80.300 cuando en realidad se pagaron $20.000).
    saveDonation({ hash: HASH, label: "$20.000", foundation: "Fundación Luz", cause: "Útiles", at: "2026-12-06T19:33:00Z", panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    fetchReceipt.mockResolvedValue({
      hash: HASH,
      at: "2026-12-06T19:33:00Z",
      ledger: 6115994,
      from: "GBEA4ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LURIHL",
      treasury: TREASURY,
      amount: 228_000_000n, // 22,80 USDC
      networkFee: 1018000n,
    });
    const el = recibo(HASH);
    document.body.append(el);
    await flush();
    expect(el.querySelector(".amount")!.textContent).toBe("$20.000");
    expect(el.textContent).not.toContain("aproximado");
  });

  it("sin donación guardada (otro dispositivo o navegador), estima con la tasa de hoy y lo avisa", async () => {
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
    await flush();
    expect(el.querySelector(".amount")!.textContent).toBe("$6.000");
    expect(el.textContent).toContain("aproximado");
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

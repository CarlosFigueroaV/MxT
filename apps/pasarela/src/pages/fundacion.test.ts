// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readEmail, rememberEmail } from "../lib/credentials";
import { decodeCharge } from "../lib/charge";
import type { Foundation } from "../lib/foundation";
import { fundacion } from "./fundacion";

const KEY = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const OWN = "CDMFCWRNCSLMR7O2WPDBDITI7CHI5255VUESJ2Y5OATZ2DE4NO7TNMTM";
const SECRET = "SBNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MHGBGS46GSNU";

const m = vi.hoisted(() => ({
  wallet: null as unknown,
  load: vi.fn(),
  local: vi.fn(),
  total: vi.fn(),
  balance: vi.fn(),
  withdraw: vi.fn(),
  donations: vi.fn(),
  secret: vi.fn(),
  forget: vi.fn(),
}));
vi.mock("../wallet/demo", () => ({ restoreDemo: () => m.wallet, demoSecret: m.secret, forgetDemo: m.forget }));
vi.mock("../lib/foundation", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/foundation")>()), loadFoundation: m.load, localFoundation: m.local }));
vi.mock("../lib/truway", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/truway")>()), campaignTotal: m.total, campaignBalance: m.balance, campaignDonations: m.donations }));
vi.mock("../lib/withdraw", () => ({ withdraw: m.withdraw }));
vi.mock("../lib/rates", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/rates")>()), copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));

const usdc = (n: number) => BigInt(n) * 10_000_000n;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const foundation: Foundation = {
  name: "Fundación Luz",
  campaigns: [
    { id: "MxT-AB23CD", goal: "2000000", title: "Útiles 2027", at: 1_700_000_002_000 },
    { id: "MxT-ZZ99YY", title: "Sin meta", at: 1_700_000_001_000 },
  ],
};
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;
const tile = (el: HTMLElement, label: string) => [...el.querySelectorAll(".kpi")].find((k) => k.querySelector(".kpi-label")!.textContent === label)!.querySelector(".kpi-value")!.textContent;
const boardCard = (el: HTMLElement, title: string) => [...el.querySelectorAll<HTMLElement>(".fdash .board-card")].find((c) => c.querySelector("h2")!.textContent === title)!;
const open = async () => {
  const el = fundacion();
  document.body.append(el);
  await flush();
  return el;
};

beforeEach(() => {
  m.wallet = { kind: "demo", publicKey: KEY, sign: async (x: string) => x };
  m.load.mockReset().mockResolvedValue(foundation);
  m.local.mockReset().mockReturnValue({ name: "", campaigns: [] });
  m.total.mockReset().mockResolvedValue(usdc(25));
  m.balance.mockReset().mockResolvedValue(usdc(25));
  m.withdraw.mockReset().mockResolvedValue({ hash: "h1", amount: usdc(25) });
  m.donations.mockReset().mockResolvedValue({ donations: [], latestLedger: 1 });
  m.secret.mockReset().mockReturnValue(SECRET);
  m.forget.mockReset();
  localStorage.clear();
  location.hash = "#/fundacion";
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("Mi fundación: sin cuenta", () => {
  it("ofrece entrar con el código o crear la primera campaña, y no busca nada en la red", async () => {
    m.wallet = null;
    const el = await open();
    // Lleva a iniciar sesión (con correo, o desde ahí con el código), y el enlace lo dice.
    expect(el.querySelector('a[href="#/ingresar"]')!.textContent).toBe("Iniciar sesión");
    expect(el.querySelector('a[href="#/cobrar"]')).not.toBeNull();
    expect(m.load).not.toHaveBeenCalled();
  });
});

describe("Mi fundación: con cuenta", () => {
  it("muestra el nombre y cada campaña con su código y su causa", async () => {
    const el = await open();
    expect(el.querySelector(".fdash h1")!.textContent).toBe("Fundación Luz");
    expect(el.textContent).toContain("Útiles 2027");
    expect(el.textContent).toContain("MxT-AB23CD");
    expect(el.textContent).toContain("Sin meta");
    expect(el.querySelectorAll(".fcampaign")).toHaveLength(2);
  });

  it("lee de Truway lo recaudado de cada campaña y lo compara con su meta", async () => {
    const el = await open();
    expect(m.total).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD");
    expect(m.total).toHaveBeenCalledWith(TREASURY, "MxT-ZZ99YY");
    const first = el.querySelector(".fcampaign")!;
    expect(first.textContent).toContain("$100.000");
    expect(first.textContent).toContain("de $2.000.000");
  });

  it("suma lo recaudado en todas las campañas", async () => {
    const el = await open();
    expect(tile(el, "Recaudado")).toBe("$200.000");
  });

  it("cada campaña se puede compartir de nuevo y tiene su panel público", async () => {
    const el = await open();
    const first = el.querySelector(".fcampaign")!;
    const share = first.querySelector<HTMLAnchorElement>('a[href^="#/campana/"]')!;
    const charge = decodeCharge(share.getAttribute("href")!.slice("#/campana/".length));
    expect(charge).toMatchObject({ to: KEY, merchant: "Fundación Luz", title: "Útiles 2027", campaign: "MxT-AB23CD", goal: "2000000", treasury: TREASURY });
    expect(first.querySelector("a[href^='#/panel/']")!.getAttribute("href")).toBe(`#/panel/${TREASURY}/MxT-AB23CD/2000000`);
    expect(el.querySelectorAll(".fcampaign")[1].querySelector("a[href^='#/panel/']")!.getAttribute("href")).toBe(`#/panel/${TREASURY}/MxT-ZZ99YY`);
  });

  it("si no se puede leer el total de una campaña lo dice, y las demás siguen", async () => {
    m.total.mockRejectedValueOnce(new Error("No pudimos leer el total de la campaña.")).mockResolvedValue(usdc(10));
    const el = await open();
    const [first, second] = [...el.querySelectorAll(".fcampaign")];
    expect(first.textContent).toContain("No pudimos leer");
    expect(second.textContent).toContain("$40.000");
  });

  it("sin campañas pregunta si está preparado para crear la primera y ofrece el botón", async () => {
    m.load.mockResolvedValue({ name: "Fundación Luz", campaigns: [] });
    const el = await open();
    expect(el.querySelector(".welcome h1")!.textContent).toBe("¿Estás preparado para crear tu primera campaña?");
    expect(el.querySelector(".welcome a.welcome-cta[href='#/cobrar']")!.textContent).toContain("Crear mi primera campaña");
    expect(m.total).not.toHaveBeenCalled();
  });

  it("muestra el país de la fundación", async () => {
    m.load.mockResolvedValue({ ...foundation, country: "CO" });
    const el = await open();
    expect(el.querySelector(".foundation-country")!.textContent).toBe("Colombia");
  });

  it("sin país no deja un renglón vacío", async () => {
    const el = await open();
    expect(el.querySelector(".foundation-country")!.hasAttribute("hidden")).toBe(true);
  });

  it("sin nombre guardado se llama Mi fundación", async () => {
    m.load.mockResolvedValue({ name: "", campaigns: foundation.campaigns });
    const el = await open();
    expect(el.querySelector(".fdash h1")!.textContent).toBe("Mi fundación");
  });

  it("tiene ← Volver y Nueva campaña", async () => {
    const el = await open();
    expect(el.textContent).toContain("← Volver");
    expect(el.querySelector('.fdash a[href="#/cobrar"]')!.textContent).toContain("Nueva campaña");
  });
});

describe("Mi fundación: el panel completo desde el inicio", () => {
  it("mientras la red responde, y sin saber nada de la fundación, solo dice que está buscando", () => {
    m.load.mockReturnValue(new Promise(() => undefined));
    const el = fundacion();
    expect(el.querySelector<HTMLElement>("[role=status]")!.hidden).toBe(false);
    expect(el.textContent).toContain("Buscando tus campañas");
    expect(el.querySelector<HTMLElement>(".welcome")!.hidden).toBe(true);
    expect(el.querySelector<HTMLElement>(".fdash")!.hidden).toBe(true);
  });

  it("si ya conoce la fundación en este navegador y no tiene campañas, muestra la invitación al instante, sin esperar a la red", () => {
    m.load.mockReturnValue(new Promise(() => undefined));
    m.local.mockReturnValue({ name: "Fundación Luz", country: "CO", campaigns: [] });
    const el = fundacion();
    expect(el.querySelector<HTMLElement>(".welcome")!.hidden).toBe(false);
    expect(el.querySelector(".welcome-hello")!.textContent).toBe("Hola, Fundación Luz");
    expect(el.querySelector(".welcome a.welcome-cta")!.textContent).toContain("Crear mi primera campaña");
    expect(el.querySelector<HTMLElement>(".fdash")!.hidden).toBe(true);
  });

  it("la invitación no muestra ni la sesión ni el país", async () => {
    rememberEmail(KEY, "ana@fundacion.org");
    m.load.mockResolvedValue({ name: "Fundación Luz", country: "CO", campaigns: [] });
    const el = await open();
    const visible = [...el.querySelectorAll<HTMLElement>(".welcome, .foundation-actions")].map((n) => n.textContent).join(" ");
    expect(visible).not.toContain("Sesión iniciada");
    expect(visible).not.toContain("Colombia");
    expect(el.querySelector<HTMLElement>(".fdash")!.hidden).toBe(true);
  });

  it("la invitación deja arriba solo ← Volver, sin botones", async () => {
    m.load.mockResolvedValue({ name: "Fundación Luz", campaigns: [] });
    const el = await open();
    const top = el.querySelector<HTMLElement>(".foundation-top")!;
    expect(top.hidden).toBe(false);
    expect(top.textContent).toContain("← Volver");
    expect(top.querySelectorAll("button")).toHaveLength(0);
    expect(top.textContent).not.toContain("Salir");
    expect(top.textContent).not.toContain("código de acceso");
  });

  it("la invitación se centra en la pantalla con su propio modo", async () => {
    m.load.mockResolvedValue({ name: "Fundación Luz", campaigns: [] });
    const el = await open();
    expect(el.classList.contains("welcome-mode")).toBe(true);
    expect(el.classList.contains("fdash-mode")).toBe(false);
  });

  it("con campañas el modo de invitación se apaga", async () => {
    const el = await open();
    expect(el.classList.contains("welcome-mode")).toBe(false);
  });

  it("si la red encuentra campañas que este navegador no recordaba, pasa de la invitación al panel", async () => {
    m.local.mockReturnValue({ name: "Fundación Luz", campaigns: [] });
    const el = await open();
    expect(el.querySelectorAll(".fcampaign")).toHaveLength(2);
    expect(el.querySelector<HTMLElement>(".welcome")!.hidden).toBe(true);
    expect(el.querySelector<HTMLElement>(".fdash")!.hidden).toBe(false);
  });

  it("con campañas, muestra el tablero completo: indicadores, gráficas vacías, dona de metas y actividad vacía", async () => {
    const el = await open();
    const titles = [...el.querySelectorAll(".fdash .board-card h2")].map((n) => n.textContent);
    expect(titles).toEqual(["Recaudado en el tiempo", "Avance de las metas", "Tus campañas", "Últimos 7 días", "Actividad reciente"]);
    expect(el.querySelectorAll(".fdash .kpi")).toHaveLength(4);
    expect(boardCard(el, "Recaudado en el tiempo").querySelector("svg.chart-total")).not.toBeNull();
    expect(boardCard(el, "Actividad reciente").textContent).toContain("Sin actividad reciente");
    expect(el.textContent).not.toContain("Las gráficas aparecen");
  });

  it("la lista de campañas queda dentro de su tarjeta del tablero", async () => {
    const el = await open();
    expect(boardCard(el, "Tus campañas").querySelectorAll(".fcampaign")).toHaveLength(2);
  });

  it("la dona junta el avance de las campañas que tienen meta", async () => {
    // $100.000 recaudados de la única meta, $2.000.000 → 5 %
    const el = await open();
    expect(boardCard(el, "Avance de las metas").querySelector(".donut-value")!.textContent).toBe("5%");
  });

  it("con el tablero a la vista, oculta la fila de arriba y deja la barra lateral con quien entró, el código y Salir", async () => {
    rememberEmail(KEY, "ana@fundacion.org");
    const el = await open();
    expect(el.classList.contains("fdash-mode")).toBe(true);
    expect(el.querySelector<HTMLElement>(".foundation-top")!.hidden).toBe(true);
    const side = el.querySelector(".dash-side")!;
    expect(side.querySelector(".dash-user strong")!.textContent).toBe("Fundación Luz");
    expect(side.textContent).toContain("ana@fundacion.org");
    expect(side.textContent).toContain("Mostrar mi código de acceso");
    expect([...side.querySelectorAll("button")].some((b) => b.textContent === "Salir")).toBe(true);
  });

  it("la invitación no es el tablero: no lleva el modo oscuro", async () => {
    m.load.mockResolvedValue({ name: "Fundación Luz", campaigns: [] });
    const el = await open();
    expect(el.classList.contains("fdash-mode")).toBe(false);
    expect(el.querySelector<HTMLElement>(".foundation-top")!.hidden).toBe(false);
  });

  it("cuenta las campañas", async () => {
    expect(tile(await open(), "Campañas")).toBe("2");
  });

  it("junta las donaciones de todas las campañas, con el nombre de cada una", async () => {
    const at = new Date().toISOString();
    m.donations.mockImplementation(async (_t: string, id: string) => ({
      donations: id === "MxT-AB23CD" ? [{ from: "GA".padEnd(56, "A"), amount: usdc(10), at, txHash: "h1" }] : [{ from: "GB".padEnd(56, "B"), amount: usdc(5), at, txHash: "h2" }],
      latestLedger: 1,
    }));
    const el = await open();
    expect(tile(el, "Donaciones")).toBe("2");
    expect(tile(el, "Donantes")).toBe("2");
    const recent = boardCard(el, "Actividad reciente");
    expect(recent.textContent).not.toContain("Sin actividad reciente");
    expect(recent.textContent).toContain("Útiles 2027");
    expect(recent.textContent).toContain("Sin meta");
    expect(recent.querySelector('a[href="#/recibo/h1"]')).not.toBeNull();
  });

  it("si no se pueden leer las donaciones de una campaña, igual muestra su total", async () => {
    m.donations.mockRejectedValue(new Error("sin red"));
    const el = await open();
    expect(tile(el, "Recaudado")).toBe("$200.000");
    expect(tile(el, "Donaciones")).toBe("0");
  });
});

describe("Mi fundación: código de acceso y salir", () => {
  it("el código está escondido hasta que se pide y entonces avisa que hay que guardarlo", async () => {
    const el = await open();
    expect(el.textContent).not.toContain(SECRET);
    button(el, "Mostrar mi código").click();
    expect(el.querySelector(".access-code")!.textContent).toBe(SECRET);
    expect(el.textContent).toContain("Guárdalo");
    button(el, "Ocultar").click();
    expect(el.textContent).not.toContain(SECRET);
  });

  it("copia el código al portapapeles", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = await open();
    button(el, "Mostrar mi código").click();
    button(el, "Copiar código").click();
    await flush();
    expect(writeText).toHaveBeenCalledWith(SECRET);
    expect(button(el, "¡Copiado!")).toBeDefined();
  });

  it("sin portapapeles muestra el código para copiarlo a mano", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("inseguro"))) } });
    const prompt = vi.fn();
    vi.stubGlobal("prompt", prompt);
    const el = await open();
    button(el, "Mostrar mi código").click();
    button(el, "Copiar código").click();
    await flush();
    expect(prompt).toHaveBeenCalledWith("Copia tu código de acceso:", SECRET);
  });

  it("salir pide confirmar: si se arrepiente, nada cambia", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    const el = await open();
    button(el, "Salir").click();
    expect(m.forget).not.toHaveBeenCalled();
    expect(location.hash).toBe("#/fundacion");
  });

  it("quien entró con correo ve con cuál, y al salir se le dice que vuelve con su correo y contraseña", async () => {
    rememberEmail(KEY, "ana@fundacion.org");
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    const el = await open();
    expect(el.querySelector(".dash-user-email")!.textContent).toBe("ana@fundacion.org");
    button(el, "Salir").click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("correo y contraseña"));
    expect(readEmail(KEY)).toBeNull();
    expect(m.forget).toHaveBeenCalledWith("cobrar");
  });

  it("sin correo (cuenta creada sin login) no muestra sesión y avisa del código de acceso", async () => {
    const el = await open();
    expect(el.querySelector<HTMLElement>(".dash-user-email")!.hidden).toBe(true);
  });

  it("al confirmar, olvida la cuenta de este navegador y vuelve a la portada", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    const el = await open();
    button(el, "Salir").click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("código de acceso"));
    expect(m.forget).toHaveBeenCalledWith("cobrar");
    expect(location.hash).toBe("#/");
  });
});

describe("Mi fundación: tesorería propia", () => {
  const withOwnTreasury: Foundation = { ...foundation, treasury: OWN, treasuryAt: 1_700_000_001_500 };

  it("lee las donaciones de cada campaña en la tesorería que le corresponde", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    await open();
    // MxT-AB23CD se creó después de la tesorería propia; MxT-ZZ99YY, antes.
    expect(m.total).toHaveBeenCalledWith(OWN, "MxT-AB23CD");
    expect(m.total).toHaveBeenCalledWith(TREASURY, "MxT-ZZ99YY");
  });

  it("el panel público y el enlace de cada campaña apuntan a su tesorería", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    const el = await open();
    const panels = [...el.querySelectorAll<HTMLAnchorElement>('a[href^="#/panel/"]')].map((a) => a.getAttribute("href"));
    expect(panels).toContain(`#/panel/${OWN}/MxT-AB23CD/2000000`);
    expect(panels).toContain(`#/panel/${TREASURY}/MxT-ZZ99YY`);
    const share = [...el.querySelectorAll<HTMLAnchorElement>('a[href^="#/campana/"]')].map((a) => decodeCharge(a.getAttribute("href")!.slice("#/campana/".length)));
    expect(share.find((c) => c.campaign === "MxT-AB23CD")?.treasury).toBe(OWN);
    expect(share.find((c) => c.campaign === "MxT-ZZ99YY")?.treasury).toBe(TREASURY);
  });

  it("sin tesorería propia, todo sigue en la de demostración", async () => {
    await open();
    expect(m.total).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD");
  });
});

describe("Mi fundación: retirar", () => {
  const withOwnTreasury: Foundation = { ...foundation, treasury: OWN, treasuryAt: 1_700_000_001_500 };
  const withdrawButton = (card: Element) => [...card.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith("Retirar"))!;

  it("una campaña con tesorería propia muestra lo disponible y deja retirar", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    const el = await open();
    const card = el.querySelector(".fcampaign")!;
    expect(m.balance).toHaveBeenCalledWith(OWN, "MxT-AB23CD");
    expect(card.textContent).toContain("Disponible para retirar: $100.000");
    expect(withdrawButton(card).disabled).toBe(false);
  });

  it("una campaña de la tesorería de demostración no se puede retirar", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    const el = await open();
    const old = el.querySelectorAll(".fcampaign")[1];
    expect(old.textContent).toContain("tesorería de demostración");
    expect(withdrawButton(old)).toBeUndefined();
    expect(m.balance).not.toHaveBeenCalledWith(TREASURY, expect.anything());
  });

  it("al retirar usa la cuenta de la fundación, su llave y todo lo disponible", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    const el = await open();
    withdrawButton(el.querySelector(".fcampaign")!).click();
    await flush();
    expect(m.withdraw).toHaveBeenCalledWith(expect.objectContaining({ publicKey: KEY }), SECRET, OWN, "MxT-AB23CD", usdc(25), expect.any(Function));
    expect(el.querySelector(".fcampaign")!.textContent).toContain("Retiraste $100.000");
  });

  it("al terminar vuelve a leer lo recaudado, que no baja", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    const el = await open();
    const before = m.total.mock.calls.length;
    withdrawButton(el.querySelector(".fcampaign")!).click();
    await flush();
    expect(m.total.mock.calls.length).toBeGreaterThan(before);
    expect(el.querySelector(".fcampaign")!.textContent).toContain("de $2.000.000");
  });

  it("si no está la llave de la cuenta, lo dice sin intentar el retiro", async () => {
    m.load.mockResolvedValue(withOwnTreasury);
    m.secret.mockReturnValue(null);
    const el = await open();
    withdrawButton(el.querySelector(".fcampaign")!).click();
    await flush();
    expect(m.withdraw).not.toHaveBeenCalled();
    expect(el.querySelector(".fcampaign [role='alert']")!.textContent).toMatch(/llave|acceso/i);
  });
});

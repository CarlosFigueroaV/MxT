// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copPerUsd, currentTrm, describeRate } from "./rates";

/** Respuestas de la TRM (datos.gov.co) y de la tasa del mercado; `null` simula que no hay red. */
function sources(trm: unknown, market: unknown) {
  return vi.fn(async (url: string) => {
    const body = url.includes("datos.gov.co") ? trm : market;
    if (body === null) throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(body));
  });
}

// La TRM del fin de semana: rige del sábado 5 al lunes 7. La del viernes 4 rige solo ese día.
const TRM_ROWS = [
  { valor: "3523.12", unidad: "COP", vigenciadesde: "2026-12-05T00:00:00.000", vigenciahasta: "2026-12-07T00:00:00.000" },
  { valor: "3517.43", unidad: "COP", vigenciadesde: "2026-12-04T00:00:00.000", vigenciahasta: "2026-12-04T00:00:00.000" },
];

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T15:00:00Z")); // domingo 6, 10:00 en Colombia
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("TRM vigente", () => {
  it("elige la fila cuyo periodo incluye el día de hoy en Colombia", () => {
    expect(currentTrm(TRM_ROWS)).toBe("3523.12");
    expect(currentTrm(TRM_ROWS, new Date("2026-12-04T20:00:00Z"))).toBe("3517.43");
  });

  it("usa la fecha de Colombia, no la UTC: el viernes a las 9 p. m. sigue siendo viernes", () => {
    expect(currentTrm(TRM_ROWS, new Date("2026-12-05T02:00:00Z"))).toBe("3517.43");
  });

  it("no usa una TRM que todavía no rige ni una vencida", () => {
    const tomorrow = [{ valor: "3600", vigenciadesde: "2026-12-07T00:00:00.000", vigenciahasta: "2026-12-07T00:00:00.000" }];
    expect(currentTrm(tomorrow)).toBeNull();
    expect(currentTrm([TRM_ROWS[1]!])).toBeNull();
  });

  it("un valor vacío, cero o que no es número no cuenta", () => {
    for (const valor of [undefined, "0", "-5", "abc"]) {
      expect(currentTrm([{ ...TRM_ROWS[0], valor }])).toBeNull();
    }
  });
});

describe("tasa COP por dólar", () => {
  it("usa la TRM oficial de hoy y la guarda 10 minutos", async () => {
    const fetchMock = sources(TRM_ROWS, { rates: { COP: 3912.456 } });
    vi.stubGlobal("fetch", fetchMock);
    expect(await copPerUsd()).toEqual({ copPerUsd: "3523.12", source: "TRM oficial", estimated: false, official: true });
    expect(await copPerUsd()).toMatchObject({ copPerUsd: "3523.12" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("si la TRM no responde, usa la tasa del mercado", async () => {
    vi.stubGlobal("fetch", sources(null, { rates: { COP: 3912.456 } }));
    expect(await copPerUsd()).toEqual({ copPerUsd: "3912.46", source: "open.er-api.com", estimated: false });
  });

  it("si no hay TRM vigente hoy, usa la tasa del mercado", async () => {
    vi.stubGlobal("fetch", sources([TRM_ROWS[1]], { rates: { COP: 3900 } }));
    expect(await copPerUsd()).toMatchObject({ copPerUsd: "3900.00", source: "open.er-api.com" });
  });

  it("vuelve a consultar cuando la tasa guardada tiene más de 10 minutos", async () => {
    vi.stubGlobal("fetch", sources(null, { rates: { COP: 4000 } }));
    await copPerUsd();
    vi.setSystemTime(new Date("2026-12-06T15:11:00Z"));
    const second = sources(TRM_ROWS, null);
    vi.stubGlobal("fetch", second);
    expect((await copPerUsd()).copPerUsd).toBe("3523.12");
    expect(second).toHaveBeenCalledOnce();
  });

  it("la TRM consultada queda guardada mientras rige, aunque se cierre la pestaña", async () => {
    vi.stubGlobal("fetch", sources(TRM_ROWS, null));
    await copPerUsd();
    sessionStorage.clear(); // otra pestaña el lunes 7, cuando todavía rige la TRM del fin de semana
    vi.setSystemTime(new Date("2026-12-07T20:00:00Z"));
    const offline = sources(null, null);
    vi.stubGlobal("fetch", offline);
    expect(await copPerUsd()).toMatchObject({ copPerUsd: "3523.12", official: true });
    expect(offline).not.toHaveBeenCalled();
  });

  it("cuando la TRM guardada vence, consulta la nueva", async () => {
    vi.stubGlobal("fetch", sources(TRM_ROWS, null));
    await copPerUsd();
    sessionStorage.clear();
    vi.setSystemTime(new Date("2026-12-08T15:00:00Z")); // martes 8
    const tuesday = [{ valor: "3530", vigenciadesde: "2026-12-08T00:00:00.000", vigenciahasta: "2026-12-08T00:00:00.000" }];
    const again = sources(tuesday, null);
    vi.stubGlobal("fetch", again);
    expect((await copPerUsd()).copPerUsd).toBe("3530.00");
    expect(again).toHaveBeenCalledOnce();
  });

  it("una TRM guardada dañada se ignora y se consulta de nuevo", async () => {
    for (const saved of ["{no es json", JSON.stringify({ trm: "-1", until: "2099-01-01" }), JSON.stringify({ trm: "3500" })]) {
      sessionStorage.clear();
      localStorage.setItem("mxt.trm", saved);
      const fetchMock = sources(TRM_ROWS, null);
      vi.stubGlobal("fetch", fetchMock);
      expect((await copPerUsd()).copPerUsd, saved).toBe("3523.12");
      expect(fetchMock, saved).toHaveBeenCalledOnce();
    }
  });

  it("dos partes de la pantalla que piden la tasa a la vez comparten una sola consulta", async () => {
    const fetchMock = sources(TRM_ROWS, null);
    vi.stubGlobal("fetch", fetchMock);
    const [a, b] = await Promise.all([copPerUsd(), copPerUsd()]);
    expect(a).toEqual(b);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("sin red usa el respaldo y lo marca como estimado", async () => {
    vi.stubGlobal("fetch", sources(null, null));
    expect(await copPerUsd()).toEqual({ copPerUsd: "3520", source: "valor de respaldo", estimated: true });
  });

  it("respuestas sin tasa válida también usan el respaldo y no se guardan", async () => {
    vi.stubGlobal("fetch", sources({ error: "x" }, { rates: { USD: 1 } }));
    expect((await copPerUsd()).estimated).toBe(true);
    vi.stubGlobal("fetch", sources([], { rates: { COP: -1 } }));
    expect((await copPerUsd()).estimated).toBe(true);
    expect(sessionStorage.length).toBe(0);
  });
});

describe("la tasa explicada en pantalla", () => {
  it("dice que es la TRM oficial de hoy y cuánto vale un dólar", () => {
    expect(describeRate({ copPerUsd: "3523.12", source: "TRM oficial", estimated: false, official: true })).toBe(
      "Tasa: TRM oficial de hoy, $3.523,12 por dólar",
    );
  });

  it("si vino del mercado, no dice que sea la oficial", () => {
    expect(describeRate({ copPerUsd: "3912.46", source: "open.er-api.com", estimated: false })).toBe(
      "Tasa del mercado de hoy: $3.912,46 por dólar",
    );
  });

  it("el respaldo se presenta como estimado", () => {
    expect(describeRate({ copPerUsd: "3520", source: "valor de respaldo", estimated: true })).toBe(
      "Tasa estimada: $3.520,00 por dólar (no pudimos consultar la de hoy)",
    );
  });
});

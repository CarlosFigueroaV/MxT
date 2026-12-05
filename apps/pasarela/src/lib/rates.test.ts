// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copPerUsd } from "./rates";

const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body)));

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("tasa COP por dólar", () => {
  it("consulta la tasa y la guarda 10 minutos", async () => {
    const fetchMock = answer({ rates: { COP: 3912.456 } });
    vi.stubGlobal("fetch", fetchMock);
    expect(await copPerUsd()).toEqual({ copPerUsd: "3912.46", source: "open.er-api.com", estimated: false });
    expect(await copPerUsd()).toMatchObject({ copPerUsd: "3912.46" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("vuelve a consultar cuando la tasa guardada tiene más de 10 minutos", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    vi.stubGlobal("fetch", answer({ rates: { COP: 4000 } }));
    await copPerUsd();
    vi.setSystemTime(new Date("2026-12-05T10:11:00Z"));
    const second = answer({ rates: { COP: 4100 } });
    vi.stubGlobal("fetch", second);
    expect((await copPerUsd()).copPerUsd).toBe("4100.00");
    expect(second).toHaveBeenCalledOnce();
  });

  it("sin red usa el respaldo y lo marca como estimado", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await copPerUsd()).toEqual({ copPerUsd: "3440", source: "valor de respaldo", estimated: true });
  });

  it("una respuesta sin COP o con COP inválido también usa el respaldo", async () => {
    vi.stubGlobal("fetch", answer({ rates: { USD: 1 } }));
    expect((await copPerUsd()).estimated).toBe(true);
    vi.stubGlobal("fetch", answer({ rates: { COP: -1 } }));
    expect((await copPerUsd()).estimated).toBe(true);
    expect(sessionStorage.length).toBe(0);
  });
});

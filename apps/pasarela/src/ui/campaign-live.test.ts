// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { campaignLive } from "./campaign-live";

const truway = vi.hoisted(() => ({ campaignTotal: vi.fn(), campaignDonations: vi.fn() }));
vi.mock("../lib/truway", () => truway);
vi.mock("../lib/rates", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/rates")>()), copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));

const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const DONOR = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const usdc = (units: number) => BigInt(units) * 10_000_000n;
const donation = (units: number, txHash: string, at: string) => ({ from: DONOR, amount: usdc(units), at, txHash });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));
  truway.campaignTotal.mockReset();
  truway.campaignDonations.mockReset();
  localStorage.clear();
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("campaña en vivo", () => {
  it("sin donaciones invita a compartir el enlace", async () => {
    truway.campaignTotal.mockResolvedValue(0n);
    truway.campaignDonations.mockResolvedValue({ donations: [], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.textContent).toContain("Todavía no hay donaciones");
    expect(el.textContent).toContain("0 donaciones");
    expect(el.textContent).toContain("Sin límite");
  });

  it("muestra total en pesos, meta, número y lista con enlace al comprobante", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(30));
    truway.campaignDonations.mockResolvedValue({
      donations: [donation(10, "t1", "2026-12-05T11:59:30Z"), donation(20, "t2", "2026-12-05T09:00:00Z")],
      latestLedger: 10,
    });
    const el = campaignLive(TREASURY, "MxT-AB23CD", "240000");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".amount")!.textContent).toBe("$120.000");
    expect(el.textContent).toContain("de $240.000");
    expect(el.textContent).toContain("50 %");
    expect(el.textContent).toContain("2 donaciones");
    const items = [...el.querySelectorAll(".feed-item")];
    // El contrato solo guarda USDC; sin el monto real guardado localmente no se inventa un peso
    // (podría no corresponder a la tasa con la que esa persona pagó realmente, p. ej. vía Pollar).
    expect(items[0].textContent).toContain("Alguien donó 10,00 dólares digitales");
    expect(items[0].textContent).toContain("GAMF…GMKW");
    expect(items[0].querySelector("a")!.getAttribute("href")).toBe("#/recibo/t1");
    expect(items[1].textContent).toContain("hace 3 horas");
  });

  it("si la donación fue hecha desde este navegador, muestra el peso real pagado (no el recalculado con la tasa de hoy)", async () => {
    const HASH = "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04";
    const { saveDonation } = await import("../lib/my-donations");
    saveDonation({ hash: HASH, label: "$19.400", foundation: "F", cause: "C", at: "2026-12-05T11:59:30Z", panel: `#/panel/${TREASURY}/MxT-AB23CD` });
    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValue({ donations: [donation(10, HASH, "2026-12-05T11:59:30Z")], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    const item = el.querySelector(".feed-item")!;
    expect(item.textContent).toContain("Alguien donó $19.400");
    expect(item.textContent).not.toContain("$40.000");
  });

  it("cada 6 s pide solo lo nuevo y lo resalta", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValueOnce({ donations: [donation(10, "t1", "2026-12-05T11:00:00Z")], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    truway.campaignTotal.mockResolvedValue(usdc(15));
    truway.campaignDonations.mockResolvedValueOnce({ donations: [donation(5, "t2", "2026-12-05T11:59:59Z")], latestLedger: 12 });
    await vi.advanceTimersByTimeAsync(6000);
    expect(truway.campaignDonations).toHaveBeenLastCalledWith(TREASURY, "MxT-AB23CD", 10);
    expect(el.textContent).toContain("2 donaciones");
    expect(el.querySelector(".feed-item.new")!.textContent).toContain("5,00 dólares digitales");
  });

  it("por defecto no dibuja gráficas: el paso de compartir se queda compacto", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValue({ donations: [donation(10, "t1", "2026-12-05T11:00:00Z")], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".insights")).toBeNull();
    expect(el.querySelector(".cost-comparison")).toBeNull();
  });

  it("con gráficas, también muestra la comparación de costos frente a una pasarela tradicional", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValue({ donations: [donation(10, "t1", "2026-12-05T11:00:00Z")], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD", undefined, { charts: true });
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".cost-comparison")).not.toBeNull();
    expect(el.textContent).toContain("Wompi");
  });

  it("con gráficas: las muestra vacías si no hay nada y se actualiza con cada donación nueva", async () => {
    truway.campaignTotal.mockResolvedValue(0n);
    truway.campaignDonations.mockResolvedValueOnce({ donations: [], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD", undefined, { charts: true });
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".insights svg.chart-total")).not.toBeNull();
    expect(el.querySelector(".insights")!.textContent).not.toContain("Las gráficas aparecen");

    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValueOnce({ donations: [donation(10, "t1", "2026-12-05T11:00:00Z")], latestLedger: 12 });
    await vi.advanceTimersByTimeAsync(6000);
    expect(el.querySelectorAll(".insights svg.chart-total circle.chart-dot")).toHaveLength(1);
    expect(el.querySelector(".insights .kpi-value")!.textContent).toBe("$40.000");

    truway.campaignTotal.mockResolvedValue(usdc(15));
    truway.campaignDonations.mockResolvedValueOnce({ donations: [donation(5, "t2", "2026-12-05T11:59:00Z")], latestLedger: 14 });
    await vi.advanceTimersByTimeAsync(6000);
    expect(el.querySelectorAll(".insights svg.chart-total circle.chart-dot")).toHaveLength(2);
  });

  it("si la red falla avisa y reintenta; al salir de la pantalla deja de consultar", async () => {
    truway.campaignTotal.mockRejectedValue(new Error("sin red"));
    truway.campaignDonations.mockResolvedValue({ donations: [], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.textContent).toContain("reintentamos en unos segundos");
    el.remove();
    const calls = truway.campaignTotal.mock.calls.length;
    await vi.advanceTimersByTimeAsync(18_000);
    expect(truway.campaignTotal.mock.calls.length).toBe(calls);
  });

  it("si el contrato tiene más que la lista (eventos de más de 7 días) lo dice y no lo esconde", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(50));
    truway.campaignDonations.mockResolvedValue({ donations: [donation(10, "t1", "2026-12-05T11:00:00Z")], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD", "400000");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".amount")!.textContent).toBe("$200.000");
    expect(el.textContent).toContain("50 %");
    expect(el.textContent).toContain("1 donación en los últimos 7 días");
    const older = el.querySelector<HTMLElement>(".feed-older")!;
    expect(older.hidden).toBe(false);
    expect(older.textContent).toContain("Además, $160.000 en donaciones de hace más de 7 días");
  });

  it("si la lista está completa no muestra el aviso", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValue({ donations: [donation(10, "t1", "2026-12-05T11:00:00Z")], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector<HTMLElement>(".feed-older")!.hidden).toBe(true);
    expect(el.textContent).not.toContain("últimos 7 días");
  });

  it("dice con qué tasa calcula los pesos", async () => {
    truway.campaignTotal.mockResolvedValue(usdc(10));
    truway.campaignDonations.mockResolvedValue({ donations: [], latestLedger: 10 });
    const el = campaignLive(TREASURY, "MxT-AB23CD");
    expect(el.querySelector(".rate-line")!.textContent).toBe("Consultando la tasa de hoy…");
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".rate-line")!.textContent).toBe("Tasa del mercado de hoy: $4.000,00 por dólar");
  });
});

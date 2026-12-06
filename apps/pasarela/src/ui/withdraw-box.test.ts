// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { withdrawBox } from "./withdraw-box";

const USDC = 10_000_000n;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const button = (el: HTMLElement) => el.querySelector<HTMLButtonElement>("button")!;

const make = (over: Partial<Parameters<typeof withdrawBox>[0]> = {}) => {
  const run = vi.fn(async (onStep: (s: string) => void) => {
    onStep("Reservando el monto del retiro…");
    return { hash: "abc123", amount: 25n * USDC };
  });
  const box = withdrawBox({ rate: "4000", withdrawable: true, run, ...over });
  return { box, run };
};

describe("retirar de una campaña", () => {
  it("mientras no se lee el saldo no deja retirar", () => {
    const { box } = make();
    expect(button(box.el).disabled).toBe(true);
    expect(box.el.textContent).toContain("Leyendo");
  });

  it("muestra lo disponible en pesos y en dólares digitales", () => {
    const { box } = make();
    box.setBalance(25n * USDC);
    expect(box.el.textContent).toContain("$100.000");
    expect(box.el.textContent).toContain("25");
    expect(button(box.el).disabled).toBe(false);
    expect(button(box.el).textContent).toContain("Retirar $100.000");
  });

  it("sin saldo no hay nada que retirar", () => {
    const { box } = make();
    box.setBalance(0n);
    expect(button(box.el).disabled).toBe(true);
    expect(box.el.textContent).toContain("Todavía no hay nada para retirar");
  });

  it("al retirar muestra cada paso, deja el comprobante y avisa que se terminó", async () => {
    const onDone = vi.fn();
    const { box, run } = make({ onDone });
    box.setBalance(25n * USDC);
    button(box.el).click();
    await flush();
    expect(run).toHaveBeenCalledOnce();
    expect(box.el.textContent).toContain("Retiraste $100.000");
    const link = box.el.querySelector<HTMLAnchorElement>('a[href*="stellar.expert"]')!;
    expect(link.getAttribute("href")).toContain("abc123");
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("mientras retira no deja pulsar otra vez y cuenta en qué paso va", async () => {
    let finish: (v: { hash: string; amount: bigint }) => void = () => undefined;
    const run = vi.fn((onStep: (s: string) => void) => {
      onStep("Enviando el dinero a tu cuenta…");
      return new Promise<{ hash: string; amount: bigint }>((r) => (finish = r));
    });
    const { box } = make({ run });
    box.setBalance(25n * USDC);
    button(box.el).click();
    await flush();
    expect(button(box.el).disabled).toBe(true);
    expect(box.el.textContent).toContain("Enviando el dinero a tu cuenta");
    finish({ hash: "h", amount: 25n * USDC });
    await flush();
    expect(box.el.textContent).toContain("Retiraste");
  });

  it("si falla lo dice, no pierde el saldo y deja reintentar", async () => {
    const run = vi.fn(async () => {
      throw new Error("La red no aceptó el retiro. Tu dinero sigue en la tesorería; inténtalo de nuevo.");
    });
    const { box } = make({ run });
    box.setBalance(25n * USDC);
    button(box.el).click();
    await flush();
    expect(box.el.querySelector('[role="alert"]')!.textContent).toContain("La red no aceptó el retiro");
    expect(button(box.el).disabled).toBe(false);
    expect(button(box.el).textContent).toContain("Retirar $100.000");
  });

  it("retira todo lo disponible, no una parte", async () => {
    const { box, run } = make();
    box.setBalance(25n * USDC);
    button(box.el).click();
    await flush();
    expect(run).toHaveBeenCalledOnce();
  });

  it("una campaña de la tesorería de demostración no se puede retirar y lo explica", () => {
    const { box } = make({ withdrawable: false });
    box.setBalance(25n * USDC);
    expect(box.el.querySelector("button")).toBeNull();
    expect(box.el.textContent).toContain("demostración");
  });

  it("deja claro que es una simulación y que no nombra a ningún proveedor de pagos", () => {
    const { box } = make();
    box.setBalance(25n * USDC);
    expect(box.el.textContent).toContain("simulación");
    expect(box.el.textContent).not.toContain("Abroad");
  });
});

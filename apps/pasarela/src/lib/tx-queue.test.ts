import { describe, expect, it } from "vitest";
import { inOrder } from "./tx-queue";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("cola de transacciones de una cuenta", () => {
  it("las tareas van una tras otra, aunque se pidan a la vez", async () => {
    const events: string[] = [];
    const task = (name: string, ms: number) => async () => {
      events.push(`${name} empieza`);
      await sleep(ms);
      events.push(`${name} termina`);
      return name;
    };
    const results = await Promise.all([inOrder(task("a", 20)), inOrder(task("b", 1)), inOrder(task("c", 1))]);
    expect(results).toEqual(["a", "b", "c"]);
    expect(events).toEqual(["a empieza", "a termina", "b empieza", "b termina", "c empieza", "c termina"]);
  });

  it("devuelve el error a quien lo pidió, y la siguiente tarea corre igual", async () => {
    const failing = inOrder(async () => {
      throw new Error("falló");
    });
    const next = inOrder(async () => "sigue");
    await expect(failing).rejects.toThrow("falló");
    await expect(next).resolves.toBe("sigue");
  });
});

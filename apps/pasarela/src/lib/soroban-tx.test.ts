import { Account, Keypair, Operation, Transaction } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { inOrder } from "./tx-queue";

const chain = vi.hoisted(() => ({ events: [] as string[] }));

vi.mock("./truway", async (importOriginal) => {
  const real = await importOriginal<typeof import("./truway")>();
  return {
    ...real,
    sorobanRpc: () => ({
      getAccount: async (id: string) => {
        chain.events.push("lee la cuenta");
        return new Account(id, "100");
      },
      prepareTransaction: async (tx: Transaction) => tx,
      sendTransaction: async () => {
        chain.events.push("envía");
        return { status: "PENDING", hash: "h" };
      },
      getTransaction: async () => {
        await new Promise((r) => setTimeout(r, 15));
        chain.events.push("confirma");
        return { status: "SUCCESS" };
      },
    }),
  };
});

import { keypairSigner, submitOperation } from "./soroban-tx";

const signer = keypairSigner(Keypair.random());
const operation = () => Operation.manageData({ name: "x", value: "y" });
const messages = { failed: "falló", slow: "lento" };

beforeEach(() => {
  chain.events = [];
});

describe("enviar una transacción de contrato", () => {
  it("espera su turno: no usa el número de secuencia mientras otra transacción de la cuenta sigue en camino", async () => {
    await Promise.all([submitOperation(signer, operation(), messages), submitOperation(signer, operation(), messages)]);
    expect(chain.events).toEqual(["lee la cuenta", "envía", "confirma", "lee la cuenta", "envía", "confirma"]);
  });

  it("comparte la cola con quien use inOrder, como la publicación de la fundación", async () => {
    const other = inOrder(async () => {
      chain.events.push("otra empieza");
      await new Promise((r) => setTimeout(r, 15));
      chain.events.push("otra termina");
    });
    await Promise.all([other, submitOperation(signer, operation(), messages)]);
    expect(chain.events).toEqual(["otra empieza", "otra termina", "lee la cuenta", "envía", "confirma"]);
  });
});

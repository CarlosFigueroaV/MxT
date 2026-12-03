import type { Charge } from "./charge";
import { horizon } from "./network";

export interface Received {
  hash: string;
  from: string;
  amount: string;
  at: string;
}

/**
 * Escucha en vivo los pagos que llegan a la cuenta del comercio y avisa cuando uno trae el
 * código de este cobro. Devuelve la función para dejar de escuchar.
 */
export function watchCharge(charge: Charge, onPaid: (r: Received) => void): () => void {
  let done = false;
  const close = horizon()
    .payments()
    .forAccount(charge.to)
    .cursor("now")
    .stream({
      onmessage: async (record) => {
        const r = record as unknown as { type: string; to?: string; from?: string; amount?: string; transaction_hash: string; created_at: string };
        if (done || r.to !== charge.to || !r.amount) return;
        const tx = await horizon().transactions().transaction(r.transaction_hash).call();
        if (tx.memo !== charge.memo) return;
        done = true;
        onPaid({ hash: r.transaction_hash, from: r.from ?? "", amount: r.amount, at: r.created_at });
      },
    });
  return () => {
    done = true;
    close();
  };
}

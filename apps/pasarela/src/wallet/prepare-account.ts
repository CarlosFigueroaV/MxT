import { createDemo, restoreDemo, type DemoStep } from "./demo";

/** En qué va la cuenta de la fundación mientras la persona llena su campaña. */
export type AccountStatus =
  | { kind: "creating"; step: DemoStep }
  | { kind: "ready"; publicKey: string }
  | { kind: "failed"; message: string };

export interface PreparedAccount {
  status(): AccountStatus;
  /** Recibe el estado actual de inmediato y cada cambio después. Un solo oyente. */
  subscribe(listener: (status: AccountStatus) => void): void;
  /** Vuelve a intentar tras un fallo. No hace nada si ya se está creando o ya está lista. */
  retry(): void;
}

const FAILED = "No pudimos crear tu cuenta de prueba. Revisa tu internet e inténtalo de nuevo.";

/** Los errores propios de la pasarela vienen en español; los técnicos nunca se muestran. */
const messageOf = (error: unknown): string => (error instanceof Error && error.name === "Error" && !("response" in error) ? error.message : FAILED);

/**
 * Prepara la cuenta de prueba de la fundación en segundo plano: arranca de inmediato, para que los
 * 10 a 20 segundos de la red pasen mientras la persona escribe el nombre, la causa y la meta.
 * Si ya hay una cuenta guardada en esta pestaña, la reutiliza.
 */
export function prepareAccount(): PreparedAccount {
  let listener: (status: AccountStatus) => void = () => undefined;
  const saved = restoreDemo("cobrar");
  let current: AccountStatus = saved ? { kind: "ready", publicKey: saved.publicKey } : { kind: "creating", step: "crear" };

  const set = (next: AccountStatus) => {
    current = next;
    listener(next);
  };

  const start = () => {
    set({ kind: "creating", step: "crear" });
    createDemo("cobrar", (step) => set({ kind: "creating", step }))
      .then((wallet) => set({ kind: "ready", publicKey: wallet.publicKey }))
      .catch((error: unknown) => set({ kind: "failed", message: messageOf(error) }));
  };

  if (!saved) start();

  return {
    status: () => current,
    subscribe(next) {
      listener = next;
      next(current);
    },
    retry() {
      if (current.kind === "failed") start();
    },
  };
}

/**
 * Las transacciones de una misma cuenta van una tras otra: dos a la vez usarían el mismo número de
 * secuencia y una se perdería (la red la deja "pendiente" y nunca se confirma). Esta cola la comparten
 * todo lo que firma con la cuenta de la fundación: publicar sus datos en Horizon y los contratos en Soroban.
 */
let queue: Promise<unknown> = Promise.resolve();

/** Corre `task` cuando terminen las anteriores. Si falla, el error es de quien la pidió; la cola sigue. */
export function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

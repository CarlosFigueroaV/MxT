/**
 * Dónde se guarda la cuenta de prueba de cada rol. Vive aparte de `wallet/demo` porque la portada
 * necesita saber si hay una cuenta guardada sin descargar la librería de Stellar.
 */
export type DemoRole = "cobrar" | "pagar";

export const demoStorageKey = (role: DemoRole) => `mxt.demo.${role}`;

/** ¿Hay una cuenta de prueba guardada para ese rol en este navegador? */
export function hasSavedAccount(role: DemoRole): boolean {
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      if (store().getItem(demoStorageKey(role))) return true;
    } catch {
      // el almacenamiento puede estar bloqueado: se prueba con el otro
    }
  }
  return false;
}

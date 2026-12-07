import { expect, type Page } from "@playwright/test";

/**
 * Paga en el sandbox de Pollar como lo haría una persona: abre su ventana desde "Abrir pasarela",
 * aprueba la verificación de identidad (datos ficticios), elige transferencia bancaria, confirma y
 * simula que la transferencia llegó. Pollar entrega los pesos menos su comisión (1 % + $400): por
 * $20.000 llegan $19.400. Solo testnet: no se mueve dinero real.
 */
export async function payWithPollar(page: Page): Promise<void> {
  const open = page.getByRole("button", { name: /^Abrir pasarela/ });
  // Antes de habilitarse, la app crea la cuenta de prueba y prepara el depósito en Pollar.
  await expect(open).toBeEnabled({ timeout: 120_000 });
  const opened = page.context().waitForEvent("page");
  await open.click();
  const pollar = await opened;
  await pollar.getByRole("button", { name: "Aprobar verificación" }).click();
  await pollar.getByRole("link", { name: "Transferencia Bancaria" }).click();
  await pollar.getByRole("button", { name: "Continuar" }).click();
  await pollar.getByRole("button", { name: "Confirmar" }).click();
  await pollar.getByRole("button", { name: "Simular transferencia recibida" }).click();
  await expect(pollar.getByText("Depósito acreditado en tu wallet")).toBeVisible({ timeout: 60_000 });
  await pollar.close();
}


import { expect, test } from "@playwright/test";

// El recorrido completo en testnet: la fundación crea su campaña, alguien dona desde el enlace,
// abre su comprobante y la donación aparece en el panel público. Nada de esto es simulado.
test("campaña → enlace → donar → comprobante → panel → Mis donaciones", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  page.on("console", (m) => (m.type() === "error" ? problems.push(`consola: ${m.text()}`) : undefined));
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP bloqueó ${e.blockedURI} (${e.violatedDirective})`)),
  );

  await test.step("la fundación crea su campaña con meta", async () => {
    await page.goto("./#/cobrar");
    await page.getByPlaceholder("Ej. Fundación Manos Unidas").fill("Fundación E2E");
    await page.getByPlaceholder("Útiles escolares 2027").fill("Prueba de punta a punta");
    await page.locator(".goal-amount").fill("1000000");
    await expect(page.getByText("Tu cuenta de prueba está lista")).toBeVisible();
    await page.getByRole("button", { name: /Crear enlace de donación/ }).click();
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.locator(".amount").first()).toHaveText("$1.000.000");
  });

  const link = await test.step("el enlace para compartir abre en esta app", async () => {
    const whatsapp = await page.locator('a[href^="https://wa.me/"]').getAttribute("href");
    const shared = decodeURIComponent(whatsapp!.split("text=")[1]);
    expect(shared).toContain("#/pagar/");
    return `./#/pagar/${shared.split("#/pagar/")[1]}`;
  });

  const panel = await test.step("alguien dona $20.000 sin tener billetera", async () => {
    await page.goto(link);
    await expect(page.getByText("Fundación E2E", { exact: true })).toBeVisible();
    await expect(page.locator(".goal")).toContainText("de $1.000.000");
    await page.getByLabel("Monto a donar en pesos").fill("20000");
    await expect(page.getByLabel("Monto a donar en pesos")).toHaveValue("$20.000");
    const donate = page.getByRole("button", { name: "Donar $20.000" });
    await expect(donate).toBeEnabled();
    await donate.click();
    // Antes de donar se "paga" con la tarjeta de prueba: no cobra nada y no guarda nada de la tarjeta.
    await expect(page.getByText("Pago de prueba: no se cobra nada")).toBeVisible();
    await page.getByRole("button", { name: "Usar la tarjeta de prueba" }).click();
    await page.getByRole("button", { name: "Pagar $20.000" }).click();
    await expect(page.getByRole("heading", { name: "¡Gracias por donar $20.000!" })).toBeVisible({ timeout: 150_000 });
    await expect(page.getByRole("heading", { name: "¡Gracias por donar $20.000!" })).toBeFocused();
    await expect(page.getByText("Tu donación quedó registrada en Truway")).toBeVisible();
    return page.getByRole("link", { name: "Ver todas las donaciones de la campaña" }).getAttribute("href");
  });

  await test.step("el comprobante se lee de la red", async () => {
    await page.getByRole("link", { name: "Ver mi comprobante" }).click();
    await expect(page.getByRole("heading", { name: "Tu donación quedó registrada en Truway" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Verificar en Stellar Expert/ })).toHaveAttribute("href", /stellar\.expert\/explorer\/testnet\/tx\//);
  });

  await test.step("la donación aparece en el panel público con la meta", async () => {
    expect(panel).toMatch(/\/1000000$/);
    // La fundación tiene su propia tesorería: el dinero no cae en la de demostración compartida.
    expect(panel).toMatch(/#\/panel\/C[A-Z2-7]{55}\//);
    expect(panel).not.toContain("CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN");
    await page.goto(`./${panel}`);
    await expect(page.getByText("1 donación", { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.locator(".feed-item")).toHaveCount(1);
    await expect(page.locator(".goal")).toContainText("de $1.000.000");
  });

  await test.step("la fundación retira lo recaudado y la meta no baja", async () => {
    await page.goto("./#/fundacion");
    const card = page.locator(".fcampaign");
    await expect(card).toContainText("Disponible para retirar");
    await card.getByRole("button", { name: /^Retirar/ }).click();
    // Son cuatro transacciones (presupuesto y pago, cada uno propuesto y aprobado) en la red real.
    await expect(card).toContainText("Retiraste", { timeout: 150_000 });
    await expect(card.getByRole("link", { name: /Ver el comprobante/ })).toHaveAttribute("href", /stellar\.expert\/explorer\/testnet\/tx\//);
    await expect(card.getByRole("button", { name: "Retirar", exact: true })).toBeDisabled();
    // Lo recaudado sigue contando: retirar no baja la meta.
    await page.reload();
    await expect(page.locator(".fcampaign .goal-raised")).toHaveText("$20.000", { timeout: 90_000 });
    await expect(page.locator(".fcampaign")).toContainText("Todavía no hay nada para retirar", { timeout: 90_000 });
  });

  await test.step("Mis donaciones la guarda y ← Volver regresa ahí desde la campaña", async () => {
    // Desde 10a269a la portada ya no tiene el botón "Mis donaciones": se abre por su dirección. Se
    // recarga la página para que "← Volver" solo conozca Mis donaciones y la campaña.
    await page.goto("./#/mis-donaciones");
    await page.reload();
    const saved = page.locator(".saved-item");
    await expect(saved).toHaveCount(1);
    await expect(saved).toContainText("Fundación E2E");
    await expect(saved).toContainText("$20.000");
    await saved.getByRole("link", { name: "Ver campaña" }).click();
    await expect(page.getByText("1 donación", { exact: true })).toBeVisible({ timeout: 90_000 });
    await page.getByRole("link", { name: "Volver", exact: true }).click();
    await expect(page).toHaveURL(/#\/mis-donaciones$/);
    await expect(page.getByRole("heading", { name: "Mis donaciones" })).toBeVisible();
  });

  expect(problems).toEqual([]);
});

// Quien abre un panel desde un enlace no tiene pantalla anterior en la app: "← Volver" va a la portada.
test("un panel abierto directo: ← Volver lleva a la portada", async ({ page }) => {
  await page.goto("./#/panel/CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN/MxT-AB23CD");
  await expect(page.getByRole("heading", { name: "Donaciones de la campaña" })).toBeVisible();
  await page.getByRole("link", { name: "Volver", exact: true }).click();
  await expect(page).toHaveURL(/\/#\/$/);
  await expect(page.getByRole("link", { name: /Recibir donaciones/ })).toBeVisible();
});

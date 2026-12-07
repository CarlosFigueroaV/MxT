import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { payWithPollar } from "./pollar";

// T39: cada pantalla, de 320 px (celular pequeño) a 1920 px (escritorio), sin desbordarse a lo
// ancho. Guarda una captura por pantalla y ancho en test-results/ para revisarlas a ojo.
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const charge = {
  v: 1,
  to: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW",
  asset: "USDC",
  amount: "12.5",
  memo: "MxT-AB23CD",
  merchant: "Fundación con un nombre bastante largo",
  title: "Útiles escolares y uniformes para 2027",
  treasury: TREASURY,
  campaign: "MxT-AB23CD",
  goal: "25000000",
};
// Una donación guardada en este navegador, con nombres largos, para llenar Mis donaciones.
const SAVED = [{
  hash: "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04",
  label: "$1.000.000",
  foundation: charge.merchant,
  cause: charge.title,
  at: "2026-12-05T12:00:00.000Z",
  panel: `#/panel/${TREASURY}/MxT-AB23CD/25000000`,
}];
const SCREENS: Record<string, { path: string; ready: string }> = {
  portada: { path: "./", ready: "text=Recibir donaciones" },
  "recibir donaciones": { path: "./#/cobrar", ready: ".goal-amount" },
  donar: { path: `./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`, ready: "text=¿Cuánto quieres donar?" },
  panel: { path: `./#/panel/${TREASURY}/MxT-AB23CD/25000000`, ready: "text=Donaciones de la campaña" },
  "mis donaciones": { path: "./#/mis-donaciones", ready: ".saved-item" },
  comprobante: { path: "./#/recibo/cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04", ready: "main h1" },
};
const WIDTHS = [320, 375, 390, 768, 1024, 1440, 1920];

test.use({ isMobile: false, hasTouch: false });
test.beforeEach(({ page }) => page.addInitScript((saved) => localStorage.setItem("mxt.donaciones", saved), JSON.stringify(SAVED)));

/** Revisa la pantalla abierta al ancho dado: nada visible se sale por la derecha. Guarda una captura. */
async function checkWidth(page: Page, info: TestInfo, name: string, width: number): Promise<void> {
  await page.waitForTimeout(300);
  // Elementos visibles que se salen por la derecha (más de 1 px, por redondeo).
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().right > window.innerWidth + 1)
      .filter((el) => !el.closest("[aria-hidden='true'], .confetti"))
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} → ${Math.round(el.getBoundingClientRect().right)} px`),
  );
  await page.screenshot({ path: info.outputPath(`${name}-${width}.png`), fullPage: true });
  expect.soft(overflow, `${name} a ${width} px`).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${name} a ${width} px: ancho total`).toBeLessThanOrEqual(width);
}

for (const [name, screen] of Object.entries(SCREENS)) {
  test(`${name} no se desborda de 320 a 1920 px`, async ({ page }, info) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(screen.path);
      await page.locator(screen.ready).first().waitFor();
      await checkWidth(page, info, name, width);
    }
  });
}

// El paso de Pollar se abre al pulsar Donar y no cobra nada hasta pagar en su ventana: se revisa a
// cada ancho. Con $50.000, más que el tope de Pollar, sale también el aviso del tope (el texto más largo).
test("la pantalla de pago en Pollar no se desborda de 320 a 1920 px", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`);
  await page.getByLabel("Monto a donar en pesos").fill("50000");
  const donate = page.getByRole("button", { name: "Donar $50.000" });
  await expect(donate).toBeEnabled({ timeout: 60_000 });
  await donate.click();
  await expect(page.getByRole("button", { name: /^Abrir pasarela/ })).toBeEnabled({ timeout: 120_000 });
  await expect(page.locator(".pollar-aviso").first()).toContainText("Pediste donar 50.000");
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await checkWidth(page, info, "pollar", width);
  }
});

// La pantalla de éxito solo aparece al donar de verdad: se dona una vez en testnet (a una campaña
// solo para esta prueba) y se revisa a cada ancho sin recargar.
test("la pantalla de éxito no se desborda de 320 a 1920 px", async ({ page }, info) => {
  const donation = { ...charge, memo: "MxT-PNTLLA", campaign: "MxT-PNTLLA" };
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`./#/pagar/${Buffer.from(JSON.stringify(donation)).toString("base64url")}`);
  await page.getByLabel("Monto a donar en pesos").fill("5000");
  const donate = page.getByRole("button", { name: "Donar $5.000" });
  await expect(donate).toBeEnabled({ timeout: 60_000 });
  await donate.click();
  await payWithPollar(page);
  // Pollar cobra 1 % + $400: de $5.000 llegan $4.550, y eso es lo que se agradece.
  await expect(page.getByRole("heading", { name: "¡Gracias por donar $4.550!" })).toBeVisible({ timeout: 150_000 });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await checkWidth(page, info, "éxito", width);
  }
});

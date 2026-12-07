import { expect, test } from "@playwright/test";

// T50: lo que axe no revisa. Se recorre Donar solo con el teclado, como lo haría quien no usa ratón.
// Sin tesorería: en las campañas con tesorería se paga en pesos por Pollar y no se elige con qué donar.
const charge = {
  v: 1,
  to: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW",
  asset: "USDC",
  amount: "12.5",
  memo: "MxT-AB23CD",
  merchant: "Fundación Teclado",
  title: "Prueba con teclado",
};

test.use({ isMobile: false, hasTouch: false });

test("¿Con qué donas? se recorre con Tab y flechas, y se anuncia como grupo de opciones", async ({ page }) => {
  await page.goto(`./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`);
  const group = page.getByRole("radiogroup", { name: "¿Con qué donas?" });
  const usdc = group.getByRole("radio", { name: /Dólares digitales/ });
  const lumens = group.getByRole("radio", { name: /Lumens/ });
  await expect(usdc).toBeChecked();
  await expect(lumens).not.toBeChecked();
  // Las flechas saltan la opción sin precio: se espera a que Horizon cotice los lumens, que con
  // varias pruebas a la vez puede tardar o fallar una vez (se vuelve a cotizar cada 15 s).
  await expect(lumens).toBeEnabled();
  await expect(lumens).toContainText(/\d XLM/);

  // Tab entra al grupo una sola vez, por la opción elegida.
  for (let i = 0; i < 15 && !(await usdc.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(usdc).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(lumens).toBeFocused();
  await expect(lumens).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(usdc).not.toBeFocused();
  await expect(lumens).not.toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(lumens).toBeFocused();
});

test("← Volver se anuncia solo como Volver", async ({ page }) => {
  await page.goto(`./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`);
  await expect(page.getByRole("link", { name: "Volver", exact: true })).toBeVisible();
});

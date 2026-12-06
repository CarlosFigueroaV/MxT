import { expect, test } from "@playwright/test";

// T51: la pantalla de donar convierte con la TRM oficial de hoy (datos.gov.co) y lo dice. Se abre
// el build de producción, así que también prueba que la política de seguridad deja consultarla.
const charge = {
  v: 1,
  to: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW",
  asset: "USDC",
  amount: "12.5",
  memo: "MxT-AB23CD",
  merchant: "Fundación TRM",
  title: "Prueba de la tasa",
  treasury: "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN",
  campaign: "MxT-AB23CD",
};

// Cada navegador de prueba empieza sin la TRM guardada, así que consulta datos.gov.co, que a veces
// tarda: un reintento evita que una demora suya se lea como una falla de la app.
test.describe.configure({ retries: 1 });

test("donar dice que convierte con la TRM oficial de hoy", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => (m.type() === "error" ? errors.push(m.text()) : undefined));
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP bloqueó ${e.blockedURI} (${e.violatedDirective})`)),
  );

  await page.goto(`./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`);
  await expect(page.locator(".rate-line")).toHaveText(/^Tasa: TRM oficial de hoy, \$\d\.\d{3},\d{2} por dólar$/, { timeout: 15_000 });

  // El monto en dólares sale de esa misma tasa: $35.000 son unos 9 o 10 dólares digitales.
  await page.getByLabel("Monto a donar en pesos").fill("35000");
  await expect(page.getByText(/^≈ (9|10),\d{2} dólares digitales \(USDC\)$/)).toBeVisible();
  expect(errors).toEqual([]);
});

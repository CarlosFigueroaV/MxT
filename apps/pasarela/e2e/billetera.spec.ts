import { expect, test, type Page } from "@playwright/test";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";

// Donar con una billetera Freighter, en testnet de verdad. La extensión no se puede instalar en una
// prueba automática, así que se simula SOLO su lado: un guion que contesta los mensajes que envía
// `@stellar/freighter-api` (el mismo cliente que usa la pasarela) y firma con una llave aleatoria de
// testnet. Todo lo demás (Friendbot, Horizon, el cambio de moneda y fund() en Truway) es la red real.
const REQUEST = "FREIGHTER_EXTERNAL_MSG_REQUEST";
const RESPONSE = "FREIGHTER_EXTERNAL_MSG_RESPONSE";

/** Simula la extensión Freighter con una billetera de testnet recién creada. */
async function installFreighter(page: Page, wallet: Keypair): Promise<void> {
  await page.exposeFunction("__freighterSign", (xdr: string) => {
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    tx.sign(wallet);
    return tx.toXDR();
  });
  await page.addInitScript(
    ({ address, request, response, passphrase }) => {
      window.addEventListener("message", async (event) => {
        const data = event.data;
        if (event.source !== window || data?.source !== request) return;
        const reply = (body: object) => window.postMessage({ source: response, messagedId: data.messageId, ...body }, window.location.origin);
        if (data.type === "REQUEST_CONNECTION_STATUS") reply({ isConnected: true });
        else if (data.type === "REQUEST_ACCESS" || data.type === "REQUEST_PUBLIC_KEY") reply({ publicKey: address });
        else if (data.type === "REQUEST_NETWORK_DETAILS") reply({ networkDetails: { network: "TESTNET", networkName: "Test Net", networkUrl: "https://horizon-testnet.stellar.org", networkPassphrase: passphrase } });
        else if (data.type === "SUBMIT_TRANSACTION") reply({ signedTransaction: await (window as unknown as { __freighterSign(x: string): Promise<string> }).__freighterSign(data.transactionXdr), signerAddress: address });
      });
    },
    { address: wallet.publicKey(), request: REQUEST, response: RESPONSE, passphrase: Networks.TESTNET },
  );
}

/** La fundación crea una campaña con meta y devuelve el enlace de donación. */
async function createCampaign(page: Page): Promise<string> {
  await page.goto("./#/cobrar");
  await page.getByPlaceholder("Ej. Fundación Manos Unidas").fill("Fundación Billetera");
  await page.getByPlaceholder("Útiles escolares 2027").fill("Prueba con Freighter");
  await page.locator(".goal-amount").fill("1000000");
  await expect(page.getByText("Tu cuenta de prueba está lista")).toBeVisible();
  await page.getByRole("button", { name: /Crear enlace de donación/ }).click();
  await expect(page.locator("canvas")).toBeVisible();
  const whatsapp = await page.locator('a[href^="https://wa.me/"]').getAttribute("href");
  return `./#/pagar/${decodeURIComponent(whatsapp!.split("text=")[1]).split("#/pagar/")[1]}`;
}

/** Abre el enlace, escribe el monto y conecta la billetera. */
async function connectWallet(page: Page, link: string, wallet: Keypair): Promise<void> {
  await page.goto(link);
  await page.reload();
  await page.getByLabel("Monto a donar en pesos").fill("20000");
  await page.getByRole("button", { name: "Sí, conectar mi billetera" }).click();
  await expect(page.locator(".payer")).toContainText("Pagas con tu billetera");
  await expect(page.locator(".payer")).toContainText(wallet.publicKey().slice(0, 4));
}

test("dona con una billetera Freighter recién creada: Friendbot, lumens → dólares digitales y fund() en Truway", async ({ page }) => {
  const wallet = Keypair.random();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
  await installFreighter(page, wallet);
  const link = await createCampaign(page);
  await connectWallet(page, link, wallet);
  await page.getByRole("radio", { name: /Lumens/ }).click();
  await page.getByRole("button", { name: "Donar $20.000" }).click();
  await expect(page.getByRole("heading", { name: "¡Gracias por donar $20.000!" })).toBeVisible({ timeout: 180_000 });
  await expect(page.getByText("Tu donación quedó registrada en Truway")).toBeVisible();
  expect(problems).toEqual([]);
});

test("billetera nueva sin dólares digitales y con la moneda por defecto: no se pierde nada y se explica qué hacer", async ({ page }) => {
  const wallet = Keypair.random();
  await installFreighter(page, wallet);
  const link = await createCampaign(page);
  await connectWallet(page, link, wallet);
  await page.getByRole("button", { name: "Donar $20.000" }).click();
  await expect(page.getByText(/no tiene suficientes dólares digitales/)).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole("heading", { name: /Gracias por donar/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Donar $20.000" })).toBeEnabled();
});

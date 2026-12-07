import { expect, test, type Browser, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { payWithPollar } from "./pollar";

// T49: la misma fundación desde equipos distintos. Cada navegador es un contexto nuevo de Playwright,
// sin nada guardado: como abrir la página en otro celular o computador. Todo corre en testnet.
const stamp = Date.now().toString(36);
const EMAIL = `e2e-${stamp}@prueba.org`;
const PASSWORD = `Prueba-${stamp}-dos`;
const FOUNDATION = "Fundación Dos Equipos";
const CAUSE = `Prueba en dos equipos ${stamp}`;

// La donación pasa por el sandbox de Pollar y la red de pruebas, que a veces tardan: un reintento
// (con correo y fundación nuevos) evita que una demora suya se lea como una falla de la app.
test.describe.configure({ retries: 1 });

const newDevice = async (browser: Browser): Promise<Page> => (await browser.newContext()).newPage();

/** Las cifras de Mi fundación como "Recaudado: $5.000 · Campañas: 1 · …", sin depender del diseño. */
const figures = (page: Page) =>
  page.locator(".kpi").evaluateAll((tiles) =>
    tiles.map((t) => `${t.querySelector(".kpi-label")?.textContent}: ${t.querySelector(".kpi-value")?.textContent}`).join(" · "));

/** Mi fundación ya cargó su nombre, su campaña y sus cifras (recaudado, campañas, donaciones, donantes). */
async function foundationLoaded(page: Page): Promise<string> {
  await expect(page.getByText(FOUNDATION).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(CAUSE).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => figures(page), { timeout: 60_000 }).toMatch(/Campañas: 1 · Donaciones: 1 · Donantes: 1/);
  return figures(page);
}

test("la misma fundación en tres navegadores: correo y contraseña, código de acceso y Salir", async ({ browser }) => {
  test.setTimeout(420_000);
  const one = await newDevice(browser);
  let link = "";

  await test.step("equipo 1: crea la fundación con correo y contraseña", async () => {
    await one.goto("./#/ingresar/cobrar");
    await expect(one.getByRole("heading", { name: "Crea tu fundación" })).toBeVisible();
    await one.getByLabel("Correo").fill(EMAIL);
    await one.getByLabel("Contraseña").fill(PASSWORD);
    await one.getByRole("button", { name: "Crear mi fundación" }).click();
    await expect(one.getByRole("heading", { name: "Ya casi está" })).toBeVisible({ timeout: 120_000 });
    await one.getByLabel("Nombre de la organización").fill(FOUNDATION);
    await one.getByLabel("País").selectOption("CO");
    await one.getByRole("button", { name: "Entrar a mi panel" }).click();
    await expect(one).toHaveURL(/#\/fundacion$/);
    await expect(one.getByText(FOUNDATION).filter({ visible: true }).first()).toBeVisible();
  });

  await test.step("equipo 1: crea una campaña", async () => {
    // El botón de la primera campaña se mueve sin parar para invitar a pulsarlo, y Playwright espera a
    // que esté quieto antes de hacer clic: se le hace clic igual, como lo haría una persona.
    await one.getByRole("link", { name: /Crear mi primera campaña|Nueva campaña/ }).first().click({ force: true });
    await expect(one.getByText("Tu cuenta de prueba está lista")).toBeVisible({ timeout: 60_000 });
    await expect(one.getByPlaceholder("Ej. Fundación Manos Unidas")).toHaveValue(FOUNDATION);
    await one.getByPlaceholder("Útiles escolares 2027").fill(CAUSE);
    await one.locator(".goal-amount").fill("1000000");
    await one.getByRole("button", { name: /Crear enlace de donación/ }).click();
    // La primera campaña crea antes la tesorería de la fundación: tarda unos segundos en la red.
    await expect(one.locator("canvas")).toBeVisible({ timeout: 120_000 });
    const whatsapp = await one.locator('a[href^="https://wa.me/"]').getAttribute("href");
    link = `./#/pagar/${decodeURIComponent(whatsapp!.split("text=")[1]!).split("#/pagar/")[1]}`;
  });

  await test.step("alguien dona $5.000 a la campaña, pagando en pesos por Pollar", async () => {
    const donor = await newDevice(browser);
    await donor.goto(link);
    await donor.getByLabel("Monto a donar en pesos").fill("5000");
    await donor.getByRole("button", { name: "Donar $5.000" }).click();
    await payWithPollar(donor);
    // Pollar cobra 1 % + $400: llegan $4.550.
    await expect(donor.getByRole("heading", { name: "¡Gracias por donar $4.550!" })).toBeVisible({ timeout: 150_000 });
    await donor.context().close();
  });

  let code = "";
  let total = "";
  await test.step("equipo 1: Mi fundación muestra la campaña, lo recaudado y el código de acceso", async () => {
    await one.goto("./#/fundacion");
    total = await foundationLoaded(one);
    expect(total).toMatch(/^Recaudado: \$[1-9]/);
    // El correo va en la barra lateral; en celular el diseño lo oculta, por eso solo se pide que esté.
    await expect(one.getByText(EMAIL).first()).toBeAttached();
    await one.getByRole("button", { name: "Mostrar mi código de acceso" }).click();
    code = (await one.locator(".access-code").textContent())!.trim();
    expect(StrKey.isValidEd25519SecretSeed(code)).toBe(true);
  });

  await test.step("equipo 2: entra con el código y ve lo mismo", async () => {
    const two = await newDevice(browser);
    await two.goto("./#/codigo");
    await two.getByLabel("Código de acceso").fill(code);
    await two.getByRole("button", { name: /Entrar/ }).click();
    await expect(two).toHaveURL(/#\/fundacion$/);
    expect(await foundationLoaded(two)).toBe(total);

    // Salir: el navegador olvida la fundación y la portada vuelve a ofrecer Ingresar.
    two.once("dialog", (dialog) => void dialog.accept());
    await two.getByRole("button", { name: "Salir" }).click();
    await expect(two).toHaveURL(/#\/$/);
    await expect(two.getByRole("link", { name: "Ingresar" })).toBeVisible();
    await two.goto("./#/fundacion");
    await expect(two.getByText("Todavía no has entrado a una fundación en este navegador.")).toBeVisible();
    await two.context().close();
  });

  await test.step("equipo 3: con la contraseña mal no entra; con la correcta ve lo mismo", async () => {
    const three = await newDevice(browser);
    await three.goto("./#/ingresar");
    await expect(three.getByRole("heading", { name: "Entra a tu fundación" })).toBeVisible();
    await three.getByLabel("Correo").fill(EMAIL.toUpperCase());
    await three.getByLabel("Contraseña").fill(`${PASSWORD}x`);
    await three.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(three.getByRole("alert")).toHaveText("Correo o contraseña incorrectos. Si aún no tienes cuenta, créala abajo.", { timeout: 30_000 });
    await three.getByLabel("Contraseña").fill(PASSWORD);
    await three.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(three).toHaveURL(/#\/fundacion$/, { timeout: 30_000 });
    expect(await foundationLoaded(three)).toBe(total);
    await three.context().close();
  });

  await one.context().close();
});

test("un código de acceso mal copiado, o de una cuenta que no existe, se explica sin entrar", async ({ page }) => {
  await page.goto("./#/codigo");
  const code = page.getByLabel("Código de acceso");
  const enter = page.getByRole("button", { name: /Entrar/ });

  await enter.click();
  await expect(page.getByRole("alert")).toHaveText("Pega tu código de acceso para entrar.");

  // Un código nuevo en cada corrida: uno fijo podría existir, porque cualquiera crea cuentas en testnet.
  const unknown = StrKey.encodeEd25519SecretSeed(createHash("sha256").update(`mxt-e2e-sin-cuenta-${stamp}`).digest());
  // Le falta la última letra, como al copiar a medias.
  await code.fill(unknown.slice(0, -1));
  await enter.click();
  await expect(page.getByRole("alert")).toHaveText("Ese código de acceso no es válido. Revisa que lo copiaste completo.");

  // Bien escrito, pero esa cuenta nunca se creó en la red de pruebas.
  await code.fill(unknown);
  await enter.click();
  await expect(page.getByRole("alert")).toHaveText("No encontramos esa cuenta en la red de pruebas. Solo sirven los códigos de acceso que da esta página.", { timeout: 30_000 });
  await expect(page).toHaveURL(/#\/codigo$/);
});

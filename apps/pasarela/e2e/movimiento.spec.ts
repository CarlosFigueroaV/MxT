import { expect, test, type Page } from "@playwright/test";

// T48: las animaciones (aurora de fondo, entrada escalonada, aro del botón de donar) en un celular
// de gama baja, simulado con la CPU 4 veces más lenta. Mide fotogramas, CLS e INP, y comprueba
// que con "reducir movimiento" no quede nada animándose.
const charge = {
  v: 1,
  to: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW",
  asset: "USDC",
  amount: "12.5",
  memo: "MxT-AB23CD",
  merchant: "Fundación Movimiento",
  title: "Prueba de rendimiento",
  treasury: "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN",
  campaign: "MxT-AB23CD",
  goal: "25000000",
};
const SCREENS: Record<string, { path: string; ready: string }> = {
  portada: { path: "./", ready: "text=Recibir donaciones" },
  donar: { path: `./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`, ready: "text=¿Con qué donas?" },
  panel: { path: `./#/panel/${charge.treasury}/MxT-AB23CD/25000000`, ready: "text=Donaciones de la campaña" },
};

/** Animaciones que siguen corriendo en la página (CSS y Web Animations), con su elemento. */
const runningAnimations = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations()
      .filter((a) => a.playState === "running")
      .map((a) => {
        const effect = a.effect as KeyframeEffect | null;
        const name = "animationName" in a ? (a as CSSAnimation).animationName : "animación";
        return `${name} en ${effect?.target?.nodeName.toLowerCase()}${effect?.pseudoElement ?? ""}.${(effect?.target as Element | null)?.className ?? ""}`;
      }),
  );

for (const [name, screen] of Object.entries(SCREENS)) {
  test(`${name}: con "reducir movimiento" no queda nada animándose`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(screen.path);
    await page.locator(screen.ready).first().waitFor();
    await page.waitForTimeout(200);
    expect(await runningAnimations(page)).toEqual([]);
  });
}

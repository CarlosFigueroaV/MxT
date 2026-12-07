import { expect, test, type Page } from "@playwright/test";

// T48: con "reducir movimiento" no debe quedar nada animándose. Las mediciones en un celular lento
// están en rendimiento.medir.ts y corren aparte, con `npm run test:e2e:medir`.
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
  donar: { path: `./#/pagar/${Buffer.from(JSON.stringify(charge)).toString("base64url")}`, ready: "text=¿Cuánto quieres donar?" },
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

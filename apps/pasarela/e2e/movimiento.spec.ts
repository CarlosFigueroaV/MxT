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

type Vitals = { __cls: number; __inp: number };

/** Ritmo de fotogramas durante `ms`: por segundo, el percentil 95 y cuántos tardan más de 50 ms. */
const frames = (page: Page, ms = 3000) =>
  page.evaluate((ms) => new Promise<{ fps: number; p95: number; tirones: number }>((resolve) => {
    const times: number[] = [];
    const tick = (t: number) => {
      times.push(t);
      if (t - times[0]! < ms) return void requestAnimationFrame(tick);
      const gaps = times.slice(1).map((x, i) => x - times[i]!).sort((a, b) => a - b);
      resolve({
        fps: Math.round((gaps.length / (times.at(-1)! - times[0]!)) * 1000),
        p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]!),
        tirones: gaps.filter((g) => g > 50).length,
      });
    };
    requestAnimationFrame(tick);
  }), ms);

const AURORA_OFF = "body::before, body::after { animation: none !important; display: none !important; }";

for (const name of ["portada", "donar"] as const) {
  test(`${name} en un celular lento (CPU ×4): fotogramas, CLS e INP`, async ({ page }, info) => {
    test.setTimeout(120_000);
    // CLS e INP con las mismas entradas que usa Chrome para Web Vitals.
    await page.addInitScript(() => {
      const w = window as unknown as Vitals;
      w.__cls = 0;
      w.__inp = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { interactionId?: number; duration: number }[]) if (e.interactionId) w.__inp = Math.max(w.__inp, e.duration);
      }).observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    const screen = SCREENS[name]!;
    await page.goto(screen.path);
    await page.locator(screen.ready).first().waitFor();
    const entrada = await frames(page);
    if (name === "donar") {
      const amount = page.getByLabel("Monto a donar en pesos");
      await amount.click();
      await page.keyboard.type("35000", { delay: 120 });
      await page.getByRole("radio", { name: /Lumens/ }).click();
      await page.getByRole("radio", { name: /Dólares digitales/ }).click();
    } else {
      await page.getByRole("link", { name: "¿Cómo funciona?" }).click();
    }
    await page.waitForTimeout(1000);
    const conAurora = await frames(page);
    await page.addStyleTag({ content: AURORA_OFF });
    const sinAurora = await frames(page);
    const vitals = await page.evaluate(() => {
      const w = window as unknown as Vitals;
      return { cls: Math.round(w.__cls * 1000) / 1000, inp: Math.round(w.__inp) };
    });
    const report = { entrada, conAurora, sinAurora, ...vitals };
    console.log(`${name} (CPU ×4): ${JSON.stringify(report)}`);
    info.annotations.push({ type: "medida", description: `${name}: ${JSON.stringify(report)}` });
    // Umbrales de "bueno" de Web Vitals.
    expect.soft(vitals.cls, "CLS").toBeLessThanOrEqual(0.1);
    expect.soft(vitals.inp, "INP en ms").toBeLessThanOrEqual(200);
  });
}

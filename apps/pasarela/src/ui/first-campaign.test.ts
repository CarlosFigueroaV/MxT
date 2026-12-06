// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { firstCampaignInvite } from "./first-campaign";

describe("invitación a crear la primera campaña", () => {
  it("hace la pregunta y ofrece el botón para empezar", () => {
    const { el } = firstCampaignInvite();
    expect(el.querySelector("h1")!.textContent).toBe("¿Estás preparado para crear tu primera campaña?");
    const cta = el.querySelector<HTMLAnchorElement>("a.welcome-cta")!;
    expect(cta.getAttribute("href")).toBe("#/cobrar");
    expect(cta.textContent).toContain("Crear mi primera campaña");
  });

  it("explica en tres pasos cómo se empieza a recibir donaciones", () => {
    const steps = [...firstCampaignInvite().el.querySelectorAll(".welcome-steps li")].map((li) => li.textContent);
    expect(steps).toHaveLength(3);
    expect(steps.join(" ")).toMatch(/causa/i);
    expect(steps.join(" ")).toMatch(/meta/i);
    expect(steps.join(" ")).toMatch(/enlace/i);
  });

  it("saluda a la fundación por su nombre y sin nombre no deja un saludo vacío", () => {
    const invite = firstCampaignInvite();
    const hello = invite.el.querySelector<HTMLElement>(".welcome-hello")!;
    expect(hello.hidden).toBe(true);
    invite.setName("Fundación Luz");
    expect(hello.textContent).toBe("Hola, Fundación Luz");
    expect(hello.hidden).toBe(false);
    invite.setName("");
    expect(hello.hidden).toBe(true);
  });

  it("el nombre se muestra como texto, nunca como HTML", () => {
    const invite = firstCampaignInvite();
    invite.setName("<b>Luz</b>");
    expect(invite.el.querySelector(".welcome-hello b")).toBeNull();
    expect(invite.el.querySelector(".welcome-hello")!.textContent).toBe("Hola, <b>Luz</b>");
  });

  it("el adorno no se lee en voz alta", () => {
    expect(firstCampaignInvite().el.querySelector(".welcome-mark")!.getAttribute("aria-hidden")).toBe("true");
  });
});

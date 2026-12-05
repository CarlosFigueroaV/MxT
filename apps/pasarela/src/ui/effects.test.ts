// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { celebrate } from "./celebrate";
import { icon } from "./icons";
import { revealOnScroll } from "./reveal";

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const motion = (reduce: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduce") }));

describe("confeti", () => {
  it("aparece 2,5 s y se va", () => {
    vi.useFakeTimers();
    motion(false);
    celebrate();
    const layer = document.querySelector(".confetti")!;
    expect(layer.children).toHaveLength(60);
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    vi.advanceTimersByTime(2600);
    expect(document.querySelector(".confetti")).toBeNull();
  });

  it("no se muestra con movimiento reducido", () => {
    motion(true);
    celebrate();
    expect(document.querySelector(".confetti")).toBeNull();
  });
});

describe("aparecer al hacer scroll", () => {
  it("escalona los hijos y marca los que entran en pantalla", () => {
    let callback: IntersectionObserverCallback = () => undefined;
    const observed: Element[] = [];
    const unobserve = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe(el: Element) {
        observed.push(el);
      }
      unobserve = unobserve;
    });
    document.body.innerHTML = '<div data-stagger><p>a</p><p>b</p></div><section data-reveal></section>';
    revealOnScroll(document.body);
    const [a, b] = document.querySelectorAll("p");
    expect(b.style.getPropertyValue("--d")).toBe("90ms");
    expect(observed).toHaveLength(3);
    callback([{ isIntersecting: true, target: a }, { isIntersecting: false, target: b }] as unknown as IntersectionObserverEntry[], {} as IntersectionObserver);
    expect(a.classList.contains("in")).toBe(true);
    expect(b.classList.contains("in")).toBe(false);
    expect(unobserve).toHaveBeenCalledWith(a);
  });
});

describe("iconos", () => {
  it("son SVG decorativos que heredan el color", () => {
    const svg = icon("donar", 20);
    expect(svg.getAttribute("width")).toBe("20");
    expect(svg.getAttribute("stroke")).toBe("currentColor");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector("path")!.getAttribute("d")).toMatch(/^M12/);
  });
});

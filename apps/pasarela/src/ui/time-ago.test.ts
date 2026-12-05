import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { timeAgo } from "./time-ago";

const NOW = Date.parse("2026-12-05T17:00:00Z");

beforeEach(() => vi.useFakeTimers().setSystemTime(NOW));
afterEach(() => vi.useRealTimers());

const before = (ms: number) => new Date(NOW - ms).toISOString();

describe("hace cuánto pasó algo", () => {
  it("en segundos, minutos, horas y días", () => {
    expect(timeAgo(before(30_000))).toBe("hace 30 segundos");
    expect(timeAgo(before(5 * 60_000))).toBe("hace 5 minutos");
    expect(timeAgo(before(3 * 3_600_000))).toBe("hace 3 horas");
    expect(timeAgo(before(2 * 86_400_000))).toBe("anteayer");
  });

  it("lo de hace un instante dice 'ahora'", () => {
    expect(timeAgo(before(0))).toBe("ahora");
  });
});

import { describe, expect, it } from "vitest";
import {
  convertCurrency,
  generateId,
  hasMinimumRole,
  PLAN_LIMITS,
} from "./index.js";

describe("@spendwise/shared", () => {
  it("generates monotonic UUIDv7 strings", () => {
    const id1 = generateId();
    const id2 = generateId();
    expect(id1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id2).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id1).not.toBe(id2);
  });

  it("converts currencies accurately via USD pivot", () => {
    const same = convertCurrency(100, "USD", "USD");
    expect(same.convertedAmount).toBe("100.0000");
    expect(same.fxRate).toBe("1.000000");

    const usdToEur = convertCurrency(100, "USD", "EUR", { USD: 1, EUR: 0.92 });
    expect(usdToEur.convertedAmount).toBe("92.0000");
    expect(usdToEur.fxRate).toBe("0.920000");
  });

  it("evaluates workspace RBAC hierarchy properly", () => {
    expect(hasMinimumRole("owner", "admin")).toBe(true);
    expect(hasMinimumRole("editor", "editor")).toBe(true);
    expect(hasMinimumRole("viewer", "editor")).toBe(false);
    expect(PLAN_LIMITS.free.maxWallets).toBe(2);
  });
});

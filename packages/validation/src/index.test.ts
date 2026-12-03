import { describe, expect, it } from "vitest";
import { createTransactionSchema, registerSchema } from "./index.js";

describe("@spendwise/validation", () => {
  it("validates user registration input", () => {
    const parsed = registerSchema.parse({
      email: "User@Example.com",
      password: "securePassword123",
      name: "Alice Finance",
      baseCurrency: "usd",
    });
    expect(parsed.email).toBe("user@example.com");
    expect(parsed.baseCurrency).toBe("USD");
  });

  it("enforces distinct destination wallet for transfers", () => {
    const walletId = "01937f5b-1234-7abc-8def-1234567890ab";
    const result = createTransactionSchema.safeParse({
      walletId,
      toWalletId: walletId,
      type: "transfer",
      amount: "25.50",
    });
    expect(result.success).toBe(false);
  });
});

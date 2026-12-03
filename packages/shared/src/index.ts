import type { MemberRole, PlanLimits, SubscriptionTier } from "@spendwise/types";

/**
 * Generates a RFC 9562 time-ordered UUIDv7 string so offline clients and backend
 * services can generate primary keys with monotonic B-tree index locality.
 */
export function generateId(): string {
  const now = BigInt(Date.now());
  const bytes = new Uint8Array(16);

  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // 48-bit millisecond timestamp in big-endian
  bytes[0] = Number((now >> 40n) & 0xffn);
  bytes[1] = Number((now >> 32n) & 0xffn);
  bytes[2] = Number((now >> 24n) & 0xffn);
  bytes[3] = Number((now >> 16n) & 0xffn);
  bytes[4] = Number((now >> 8n) & 0xffn);
  bytes[5] = Number(now & 0xffn);

  // Version 7 (0111) & Variant RFC 4122 (10)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const SUPPORTED_CURRENCIES = [
  { code: "USD", symbol: "$", name: "US Dollar", decimals: 2 },
  { code: "EUR", symbol: "€", name: "Euro", decimals: 2 },
  { code: "GBP", symbol: "£", name: "British Pound", decimals: 2 },
  { code: "INR", symbol: "₹", name: "Indian Rupee", decimals: 2 },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", decimals: 0 },
  { code: "CAD", symbol: "CA$", name: "Canadian Dollar", decimals: 2 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", decimals: 2 },
  { code: "CHF", symbol: "CHF", name: "Swiss Franc", decimals: 2 },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", decimals: 2 },
  { code: "AED", symbol: "AED", name: "UAE Dirham", decimals: 2 },
] as const;

export const DEFAULT_FX_RATES_FROM_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  INR: 84.5,
  JPY: 154.2,
  CAD: 1.39,
  AUD: 1.53,
  CHF: 0.88,
  SGD: 1.34,
  AED: 3.6725,
};

/**
 * Converts an amount from `fromCurrency` to `toCurrency` using a map of rates
 * relative to USD (i.e. 1 USD = rates[currency]).
 */
export function convertCurrency(
  amount: number | string,
  fromCurrency: string,
  toCurrency: string,
  usdRates: Record<string, number> = DEFAULT_FX_RATES_FROM_USD
): { convertedAmount: string; fxRate: string } {
  const numericAmount = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(numericAmount)) {
    throw new Error(`Invalid monetary amount: ${String(amount)}`);
  }

  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) {
    return {
      convertedAmount: numericAmount.toFixed(4),
      fxRate: "1.000000",
    };
  }

  const fromRate = usdRates[from];
  const toRate = usdRates[to];
  if (!fromRate || !toRate) {
    throw new Error(`Unsupported FX pair: ${from} -> ${to}`);
  }

  const rate = toRate / fromRate;
  const converted = numericAmount * rate;
  return {
    convertedAmount: converted.toFixed(4),
    fxRate: rate.toFixed(6),
  };
}

export function formatMoney(
  amount: number | string,
  currency = "USD",
  locale = "en-US"
): string {
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: currency.toUpperCase() === "JPY" ? 0 : 2,
    }).format(safeValue);
  } catch {
    return `${currency.toUpperCase()} ${safeValue.toFixed(2)}`;
  }
}

export function addDecimalStrings(a: string | number, b: string | number): string {
  const sum = Number(a) + Number(b);
  return sum.toFixed(4);
}

export function subtractDecimalStrings(a: string | number, b: string | number): string {
  const diff = Number(a) - Number(b);
  return diff.toFixed(4);
}

export const PLAN_LIMITS: Record<SubscriptionTier, PlanLimits> = {
  free: {
    maxWallets: 2,
    maxFamilyWorkspaces: 1,
    maxFamilyMembers: 2,
    maxBudgets: 3,
    maxGoals: 2,
    maxAttachmentMb: 5,
    csvExport: false,
    autoFxSync: false,
  },
  pro: {
    maxWallets: 50,
    maxFamilyWorkspaces: 2,
    maxFamilyMembers: 4,
    maxBudgets: 50,
    maxGoals: 25,
    maxAttachmentMb: 100,
    csvExport: true,
    autoFxSync: true,
  },
  family_plus: {
    maxWallets: 200,
    maxFamilyWorkspaces: 10,
    maxFamilyMembers: 12,
    maxBudgets: 200,
    maxGoals: 100,
    maxAttachmentMb: 500,
    csvExport: true,
    autoFxSync: true,
  },
};

export const ROLE_RANK: Record<MemberRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function hasMinimumRole(userRole: MemberRole, requiredRole: MemberRole): boolean {
  return ROLE_RANK[userRole] >= ROLE_RANK[requiredRole];
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

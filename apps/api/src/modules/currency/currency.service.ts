import { db, eq, exchangeRates } from "@spendwise/database";
import {
  AppError,
  convertCurrency,
  DEFAULT_FX_RATES_FROM_USD,
  SUPPORTED_CURRENCIES,
} from "@spendwise/shared";
import { cache } from "../../config/redis.js";

const FX_CACHE_KEY = "fx:usd_rates";

export async function getUsdRatesMap(): Promise<Record<string, number>> {
  const cached = await cache.get(FX_CACHE_KEY);
  if (cached) {
    try {
      return JSON.parse(cached) as Record<string, number>;
    } catch {
      // ignore parse errors
    }
  }

  const rows = await db.select().from(exchangeRates);
  const map: Record<string, number> = { ...DEFAULT_FX_RATES_FROM_USD };
  for (const row of rows) {
    const val = Number(row.rateFromUsd);
    if (Number.isFinite(val) && val > 0) {
      map[row.code] = val;
    }
  }
  await cache.set(FX_CACHE_KEY, JSON.stringify(map), 300);
  return map;
}

export async function listExchangeRates() {
  const rows = await db.select().from(exchangeRates);
  return {
    supportedCurrencies: SUPPORTED_CURRENCIES,
    rates: rows.map((r) => ({
      code: r.code,
      rateFromUsd: r.rateFromUsd,
      source: r.source,
      updatedAt: r.updatedAt.toISOString(),
    })),
  };
}

export async function refreshLiveExchangeRates(): Promise<{
  updated: number;
  source: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AppError("FX provider returned an error", 502, "FX_UPSTREAM_ERROR");
    }
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (!data.rates) {
      throw new AppError("Invalid FX provider payload", 502, "FX_UPSTREAM_ERROR");
    }

    let updated = 0;
    for (const curr of SUPPORTED_CURRENCIES) {
      const rate = data.rates[curr.code];
      if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
        await db
          .insert(exchangeRates)
          .values({
            code: curr.code,
            rateFromUsd: rate.toFixed(6),
            source: "open.er-api",
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: exchangeRates.code,
            set: {
              rateFromUsd: rate.toFixed(6),
              source: "open.er-api",
              updatedAt: new Date(),
            },
          });
        updated += 1;
      }
    }
    await cache.del(FX_CACHE_KEY);
    return { updated, source: "open.er-api" };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      "Could not reach live FX provider; using cached rates",
      503,
      "FX_UNAVAILABLE"
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function overrideExchangeRate(code: string, rateFromUsd: number) {
  const normalized = code.toUpperCase();
  if (!Number.isFinite(rateFromUsd) || rateFromUsd <= 0) {
    throw new AppError("Rate must be positive", 400, "INVALID_RATE");
  }
  await db
    .insert(exchangeRates)
    .values({
      code: normalized,
      rateFromUsd: rateFromUsd.toFixed(6),
      source: "manual",
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: exchangeRates.code,
      set: {
        rateFromUsd: rateFromUsd.toFixed(6),
        source: "manual",
        updatedAt: new Date(),
      },
    });
  await cache.del(FX_CACHE_KEY);
  const [updated] = await db
    .select()
    .from(exchangeRates)
    .where(eq(exchangeRates.code, normalized))
    .limit(1);
  return updated;
}

export async function convertWithStoredRates(
  amount: string | number,
  fromCurrency: string,
  toCurrency: string
) {
  const rates = await getUsdRatesMap();
  return convertCurrency(amount, fromCurrency, toCurrency, rates);
}

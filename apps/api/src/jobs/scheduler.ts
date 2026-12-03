import { processDueRecurringRules } from "../modules/recurring/recurring.service.js";
import { refreshLiveExchangeRates } from "../modules/currency/currency.service.js";

let recurringTimer: NodeJS.Timeout | null = null;
let fxTimer: NodeJS.Timeout | null = null;

export function startBackgroundJobs() {
  if (process.env.NODE_ENV === "test") return;

  // Check due recurring transactions every 60 seconds
  recurringTimer = setInterval(() => {
    processDueRecurringRules().catch((err) =>
      console.error("[Jobs] Recurring processor error:", err)
    );
  }, 60_000);

  // Refresh live exchange rates every 6 hours
  fxTimer = setInterval(() => {
    refreshLiveExchangeRates().catch(() => undefined);
  }, 6 * 60 * 60 * 1000);
}

export function stopBackgroundJobs() {
  if (recurringTimer) clearInterval(recurringTimer);
  if (fxTimer) clearInterval(fxTimer);
}

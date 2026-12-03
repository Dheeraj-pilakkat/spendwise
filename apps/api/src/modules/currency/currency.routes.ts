import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import {
  convertWithStoredRates,
  listExchangeRates,
  overrideExchangeRate,
  refreshLiveExchangeRates,
} from "./currency.service.js";

export const currencyRouter = Router();

currencyRouter.get("/rates", async (_req, res, next) => {
  try {
    const result = await listExchangeRates();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

currencyRouter.get("/convert", async (req, res, next) => {
  try {
    const amount = String(req.query.amount ?? "0");
    const from = String(req.query.from ?? "USD");
    const to = String(req.query.to ?? "USD");
    const converted = await convertWithStoredRates(amount, from, to);
    res.json({ from: from.toUpperCase(), to: to.toUpperCase(), amount, ...converted });
  } catch (err) {
    next(err);
  }
});

currencyRouter.post("/refresh", requireAuth, async (_req, res, next) => {
  try {
    const result = await refreshLiveExchangeRates();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

currencyRouter.put(
  "/rates/:code",
  requireAuth,
  validateBody(z.object({ rateFromUsd: z.number().positive() })),
  async (req, res, next) => {
    try {
      const rate = await overrideExchangeRate(
        String(req.params.code),
        req.body.rateFromUsd
      );
      res.json({ rate });
    } catch (err) {
      next(err);
    }
  }
);

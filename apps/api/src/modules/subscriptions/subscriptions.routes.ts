import { changeSubscriptionSchema } from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import {
  cancelSubscriptionRenewal,
  changeSubscriptionPlan,
  getUserSubscription,
  PLAN_CATALOG,
} from "./subscriptions.service.js";

export const subscriptionsRouter = Router();

subscriptionsRouter.get("/plans", (_req, res) => {
  res.json({ plans: PLAN_CATALOG });
});

subscriptionsRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const result = await getUserSubscription(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.post(
  "/change",
  requireAuth,
  validateBody(changeSubscriptionSchema),
  async (req, res, next) => {
    try {
      const result = await changeSubscriptionPlan(req.user!.id, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

subscriptionsRouter.post("/cancel", requireAuth, async (req, res, next) => {
  try {
    const result = await cancelSubscriptionRenewal(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

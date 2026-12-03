import { createBudgetSchema, updateBudgetSchema } from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  createBudget,
  deleteBudget,
  listBudgets,
  updateBudget,
} from "./budgets.service.js";

export const budgetsRouter = Router({ mergeParams: true });

budgetsRouter.use(requireAuth);

budgetsRouter.get(
  "/",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const items = await listBudgets(req.workspaceId!);
      res.json({ budgets: items });
    } catch (err) {
      next(err);
    }
  }
);

budgetsRouter.post(
  "/",
  requireWorkspaceRole("editor"),
  validateBody(createBudgetSchema),
  async (req, res, next) => {
    try {
      const budget = await createBudget(
        req.workspaceId!,
        req.user!.subscriptionTier,
        req.body
      );
      res.status(201).json({ budget });
    } catch (err) {
      next(err);
    }
  }
);

budgetsRouter.patch(
  "/:budgetId",
  requireWorkspaceRole("editor"),
  validateBody(updateBudgetSchema),
  async (req, res, next) => {
    try {
      const budget = await updateBudget(
        req.workspaceId!,
        String(req.params.budgetId),
        req.body
      );
      res.json({ budget });
    } catch (err) {
      next(err);
    }
  }
);

budgetsRouter.delete(
  "/:budgetId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await deleteBudget(
        req.workspaceId!,
        String(req.params.budgetId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

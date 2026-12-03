import {
  createRecurringSchema,
  updateRecurringSchema,
} from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  createRecurringRule,
  deleteRecurringRule,
  listRecurringRules,
  processDueRecurringRules,
  updateRecurringRule,
} from "./recurring.service.js";

export const recurringRouter = Router({ mergeParams: true });

recurringRouter.use(requireAuth);

recurringRouter.get(
  "/",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const rules = await listRecurringRules(req.workspaceId!);
      res.json({ rules });
    } catch (err) {
      next(err);
    }
  }
);

recurringRouter.post(
  "/",
  requireWorkspaceRole("editor"),
  validateBody(createRecurringSchema),
  async (req, res, next) => {
    try {
      const rule = await createRecurringRule(
        req.workspaceId!,
        req.user!.id,
        req.body
      );
      res.status(201).json({ rule });
    } catch (err) {
      next(err);
    }
  }
);

recurringRouter.post(
  "/run-due",
  requireWorkspaceRole("editor"),
  async (req, res, next) => {
    try {
      const result = await processDueRecurringRules(req.workspaceId!);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

recurringRouter.patch(
  "/:ruleId",
  requireWorkspaceRole("editor"),
  validateBody(updateRecurringSchema),
  async (req, res, next) => {
    try {
      const rule = await updateRecurringRule(
        req.workspaceId!,
        String(req.params.ruleId),
        req.body
      );
      res.json({ rule });
    } catch (err) {
      next(err);
    }
  }
);

recurringRouter.delete(
  "/:ruleId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await deleteRecurringRule(
        req.workspaceId!,
        String(req.params.ruleId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

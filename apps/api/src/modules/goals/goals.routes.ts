import {
  contributeGoalSchema,
  createGoalSchema,
  updateGoalSchema,
} from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  contributeToGoal,
  createGoal,
  deleteGoal,
  listGoals,
  updateGoal,
} from "./goals.service.js";

export const goalsRouter = Router({ mergeParams: true });

goalsRouter.use(requireAuth);

goalsRouter.get(
  "/",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const items = await listGoals(req.workspaceId!);
      res.json({ goals: items });
    } catch (err) {
      next(err);
    }
  }
);

goalsRouter.post(
  "/",
  requireWorkspaceRole("editor"),
  validateBody(createGoalSchema),
  async (req, res, next) => {
    try {
      const goal = await createGoal(
        req.workspaceId!,
        req.user!.subscriptionTier,
        req.body
      );
      res.status(201).json({ goal });
    } catch (err) {
      next(err);
    }
  }
);

goalsRouter.patch(
  "/:goalId",
  requireWorkspaceRole("editor"),
  validateBody(updateGoalSchema),
  async (req, res, next) => {
    try {
      const goal = await updateGoal(
        req.workspaceId!,
        String(req.params.goalId),
        req.body
      );
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  }
);

goalsRouter.post(
  "/:goalId/contribute",
  requireWorkspaceRole("editor"),
  validateBody(contributeGoalSchema),
  async (req, res, next) => {
    try {
      const goal = await contributeToGoal(
        req.workspaceId!,
        req.user!.id,
        String(req.params.goalId),
        req.body
      );
      res.json({ goal });
    } catch (err) {
      next(err);
    }
  }
);

goalsRouter.delete(
  "/:goalId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await deleteGoal(
        req.workspaceId!,
        String(req.params.goalId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

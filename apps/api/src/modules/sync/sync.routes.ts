import { syncPushSchema } from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import { pullSyncDelta, pushSyncMutations } from "./sync.service.js";

export const syncRouter = Router();

syncRouter.use(requireAuth);

syncRouter.get(
  "/pull",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const since = req.query.since as string | undefined;
      const result = await pullSyncDelta(req.user!.id, req.workspaceId!, since);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

syncRouter.post(
  "/push",
  requireWorkspaceRole("editor"),
  validateBody(syncPushSchema),
  async (req, res, next) => {
    try {
      const result = await pushSyncMutations(
        req.user!.id,
        req.workspaceId!,
        req.user!.subscriptionTier,
        req.workspaceRole!,
        req.body.mutations
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

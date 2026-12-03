import { createWalletSchema, updateWalletSchema } from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  createWallet,
  deleteWallet,
  listWallets,
  updateWallet,
} from "./wallets.service.js";

export const walletsRouter = Router({ mergeParams: true });

walletsRouter.use(requireAuth);

walletsRouter.get(
  "/",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const items = await listWallets(req.workspaceId!);
      res.json({ wallets: items });
    } catch (err) {
      next(err);
    }
  }
);

walletsRouter.post(
  "/",
  requireWorkspaceRole("editor"),
  validateBody(createWalletSchema),
  async (req, res, next) => {
    try {
      const wallet = await createWallet(
        req.workspaceId!,
        req.user!.subscriptionTier,
        req.body
      );
      res.status(201).json({ wallet });
    } catch (err) {
      next(err);
    }
  }
);

walletsRouter.patch(
  "/:walletId",
  requireWorkspaceRole("editor"),
  validateBody(updateWalletSchema),
  async (req, res, next) => {
    try {
      const wallet = await updateWallet(
        req.workspaceId!,
        String(req.params.walletId),
        req.body
      );
      res.json({ wallet });
    } catch (err) {
      next(err);
    }
  }
);

walletsRouter.delete(
  "/:walletId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await deleteWallet(
        req.workspaceId!,
        String(req.params.walletId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

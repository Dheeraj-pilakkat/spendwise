import {
  createTransactionSchema,
  updateTransactionSchema,
} from "@spendwise/validation";
import type { TransactionType } from "@spendwise/types";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  createTransaction,
  deleteTransaction,
  exportTransactionsCsv,
  listTransactions,
  updateTransaction,
} from "./transactions.service.js";

export const transactionsRouter = Router({ mergeParams: true });

transactionsRouter.use(requireAuth);

transactionsRouter.get(
  "/",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const result = await listTransactions(req.workspaceId!, {
        walletId: req.query.walletId as string | undefined,
        categoryId: req.query.categoryId as string | undefined,
        type: req.query.type as TransactionType | undefined,
        search: req.query.search as string | undefined,
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
        offset: req.query.offset ? Number(req.query.offset) : undefined,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

transactionsRouter.get(
  "/export/csv",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const csv = await exportTransactionsCsv(
        req.workspaceId!,
        req.user!.subscriptionTier
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="spendwise-transactions.csv"'
      );
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

transactionsRouter.post(
  "/",
  requireWorkspaceRole("editor"),
  validateBody(createTransactionSchema),
  async (req, res, next) => {
    try {
      const transaction = await createTransaction(
        req.workspaceId!,
        req.user!.id,
        req.body
      );
      res.status(201).json({ transaction });
    } catch (err) {
      next(err);
    }
  }
);

transactionsRouter.patch(
  "/:transactionId",
  requireWorkspaceRole("editor"),
  validateBody(updateTransactionSchema),
  async (req, res, next) => {
    try {
      const transaction = await updateTransaction(
        req.workspaceId!,
        String(req.params.transactionId),
        req.body
      );
      res.json({ transaction });
    } catch (err) {
      next(err);
    }
  }
);

transactionsRouter.delete(
  "/:transactionId",
  requireWorkspaceRole("editor"),
  async (req, res, next) => {
    try {
      const result = await deleteTransaction(
        req.workspaceId!,
        String(req.params.transactionId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

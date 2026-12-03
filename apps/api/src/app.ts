import { db, sql } from "@spendwise/database";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { cache } from "./config/redis.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { attachmentsRouter } from "./modules/attachments/attachments.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { budgetsRouter } from "./modules/budgets/budgets.routes.js";
import { categoriesRouter } from "./modules/categories/categories.routes.js";
import { currencyRouter } from "./modules/currency/currency.routes.js";
import { goalsRouter } from "./modules/goals/goals.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { recurringRouter } from "./modules/recurring/recurring.routes.js";
import { subscriptionsRouter } from "./modules/subscriptions/subscriptions.routes.js";
import { syncRouter } from "./modules/sync/sync.routes.js";
import { transactionsRouter } from "./modules/transactions/transactions.routes.js";
import { walletsRouter } from "./modules/wallets/wallets.routes.js";
import { workspacesRouter } from "./modules/workspaces/workspaces.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: [env.APP_URL, "http://localhost:3000", "http://localhost:3010"],
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());

  app.get("/health", async (_req, res) => {
    try {
      await db.execute(sql`select 1`);
      const cacheStatus = await cache.ping();
      res.json({
        status: "ok",
        service: "spendwise-api",
        database: "ok",
        cache: cacheStatus,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: "degraded",
        error: err instanceof Error ? err.message : "Database unavailable",
      });
    }
  });

  const api = express.Router();
  api.use("/auth", authRouter);
  api.use("/workspaces", workspacesRouter);
  api.use("/workspaces/:workspaceId/wallets", walletsRouter);
  api.use("/workspaces/:workspaceId/categories", categoriesRouter);
  api.use("/workspaces/:workspaceId/transactions", transactionsRouter);
  api.use("/workspaces/:workspaceId/budgets", budgetsRouter);
  api.use("/workspaces/:workspaceId/goals", goalsRouter);
  api.use("/workspaces/:workspaceId/recurring", recurringRouter);
  api.use("/workspaces/:workspaceId/analytics", analyticsRouter);
  api.use("/workspaces/:workspaceId", attachmentsRouter);
  api.use("/currency", currencyRouter);
  api.use("/notifications", notificationsRouter);
  api.use("/sync", syncRouter);
  api.use("/subscriptions", subscriptionsRouter);
  api.use("/admin", adminRouter);

  app.use("/api/v1", api);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "Endpoint not found" },
    });
  });

  app.use(errorHandler);

  return app;
}

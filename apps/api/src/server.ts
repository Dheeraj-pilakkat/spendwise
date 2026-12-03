import { pgSql } from "@spendwise/database";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { cache } from "./config/redis.js";
import { startBackgroundJobs, stopBackgroundJobs } from "./jobs/scheduler.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`SpendWise API listening on http://localhost:${env.PORT}`);
  startBackgroundJobs();
});

async function shutdown() {
  stopBackgroundJobs();
  server.close(async () => {
    await cache.close();
    await pgSql.end();
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

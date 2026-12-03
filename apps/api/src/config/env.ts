import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT: Number(process.env.PORT ?? 4010),
  APP_URL: process.env.APP_URL ?? "http://localhost:3010",
  API_URL: process.env.API_URL ?? "http://localhost:4010",
  DATABASE_URL:
    process.env.DATABASE_URL ??
    "postgresql://spendwise:spendwise_dev_password@localhost:5435/spendwise",
  REDIS_URL: process.env.REDIS_URL ?? "redis://localhost:6380",
  SESSION_SECRET:
    process.env.SESSION_SECRET ??
    "spendwise_dev_session_secret_change_in_production_32chars_min",
  COOKIE_NAME: "spendwise_session",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? "",
  GOOGLE_REDIRECT_URI:
    process.env.GOOGLE_REDIRECT_URI ??
    "http://localhost:4010/api/v1/auth/google/callback",
  S3_ENDPOINT: process.env.S3_ENDPOINT ?? "",
  S3_REGION: process.env.S3_REGION ?? "us-east-1",
  S3_BUCKET: process.env.S3_BUCKET ?? "spendwise-attachments",
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID ?? "",
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY ?? "",
  LOCAL_STORAGE_DIR:
    process.env.LOCAL_STORAGE_DIR ??
    path.resolve(__dirname, "../../../.storage"),
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET ?? "",
};

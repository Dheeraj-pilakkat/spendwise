import { AppError } from "@spendwise/shared";
import type { NextFunction, Request, Response } from "express";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details ?? null,
      },
    });
  }

  const message =
    err instanceof Error ? err.message : "An unexpected error occurred";
  if (process.env.NODE_ENV !== "test") {
    console.error("[API Error]", err);
  }
  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        process.env.NODE_ENV === "production"
          ? "Internal server error"
          : message,
    },
  });
}

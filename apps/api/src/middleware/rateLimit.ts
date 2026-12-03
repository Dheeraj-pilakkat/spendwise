import { AppError } from "@spendwise/shared";
import type { NextFunction, Request, Response } from "express";
import { cache } from "../config/redis.js";

export function rateLimit(options: {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (process.env.NODE_ENV === "test") {
        return next();
      }
      const identifier = req.user?.id ?? req.ip ?? "anon";
      const key = `rl:${options.keyPrefix}:${identifier}`;
      const count = await cache.incrWithExpiry(key, options.windowSeconds);
      res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
      res.setHeader(
        "X-RateLimit-Remaining",
        String(Math.max(0, options.maxRequests - count))
      );

      if (count > options.maxRequests) {
        return next(
          new AppError(
            "Too many requests. Please slow down.",
            429,
            "RATE_LIMIT_EXCEEDED"
          )
        );
      }
      return next();
    } catch {
      return next();
    }
  };
}

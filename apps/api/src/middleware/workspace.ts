import { and, db, eq, workspaceMembers } from "@spendwise/database";
import { AppError, hasMinimumRole } from "@spendwise/shared";
import type { MemberRole } from "@spendwise/types";
import type { NextFunction, Request, Response } from "express";

export function requireWorkspaceRole(minRole: MemberRole = "viewer") {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new AppError("Authentication required", 401, "UNAUTHORIZED");
      }

      const rawWsId =
        req.params.workspaceId ??
        req.query.workspaceId ??
        req.body?.workspaceId;
      const workspaceId = Array.isArray(rawWsId)
        ? rawWsId[0]
        : (rawWsId as string | undefined);

      if (!workspaceId) {
        throw new AppError(
          "Workspace ID is required",
          400,
          "WORKSPACE_ID_REQUIRED"
        );
      }

      const membership = await db
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspaceId),
            eq(workspaceMembers.userId, req.user.id)
          )
        )
        .limit(1);

      const member = membership[0];
      if (!member) {
        throw new AppError(
          "You do not have access to this workspace",
          403,
          "WORKSPACE_FORBIDDEN"
        );
      }

      if (!hasMinimumRole(member.role, minRole)) {
        throw new AppError(
          `Requires at least '${minRole}' role in workspace`,
          403,
          "INSUFFICIENT_ROLE"
        );
      }

      req.workspaceId = workspaceId;
      req.workspaceRole = member.role;
      next();
    } catch (err) {
      next(err);
    }
  };
}

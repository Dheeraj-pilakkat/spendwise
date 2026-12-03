import {
  createWorkspaceSchema,
  inviteMemberSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
} from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspaceAuditLogs,
  inviteMember,
  listPendingInvitationsForUser,
  listUserWorkspaces,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  removeMember,
  respondToInvitation,
  revokeInvitation,
  updateMemberRole,
  updateWorkspace,
} from "./workspaces.service.js";

export const workspacesRouter = Router();

workspacesRouter.use(requireAuth);

workspacesRouter.get("/", async (req, res, next) => {
  try {
    const list = await listUserWorkspaces(req.user!.id);
    res.json({ workspaces: list });
  } catch (err) {
    next(err);
  }
});

workspacesRouter.post(
  "/",
  validateBody(createWorkspaceSchema),
  async (req, res, next) => {
    try {
      const workspace = await createWorkspace(
        req.user!.id,
        req.user!.subscriptionTier,
        req.body
      );
      res.status(201).json({ workspace });
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.get("/invitations/me", async (req, res, next) => {
  try {
    const list = await listPendingInvitationsForUser(req.user!.email);
    res.json({ invitations: list });
  } catch (err) {
    next(err);
  }
});

workspacesRouter.post("/invitations/:invitationId/accept", async (req, res, next) => {
  try {
    const result = await respondToInvitation(
      String(req.params.invitationId),
      req.user!.id,
      req.user!.email,
      "accept"
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

workspacesRouter.post("/invitations/:invitationId/reject", async (req, res, next) => {
  try {
    const result = await respondToInvitation(
      String(req.params.invitationId),
      req.user!.id,
      req.user!.email,
      "reject"
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

workspacesRouter.patch(
  "/:workspaceId",
  requireWorkspaceRole("admin"),
  validateBody(updateWorkspaceSchema),
  async (req, res, next) => {
    try {
      const workspace = await updateWorkspace(
        String(req.params.workspaceId),
        req.user!.id,
        req.body
      );
      res.json({ workspace });
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.delete(
  "/:workspaceId",
  requireWorkspaceRole("owner"),
  async (req, res, next) => {
    try {
      const result = await deleteWorkspace(
        String(req.params.workspaceId),
        req.user!.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.get(
  "/:workspaceId/members",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const members = await listWorkspaceMembers(String(req.params.workspaceId));
      res.json({ members });
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.patch(
  "/:workspaceId/members/:userId",
  requireWorkspaceRole("admin"),
  validateBody(updateMemberRoleSchema),
  async (req, res, next) => {
    try {
      const member = await updateMemberRole(
        String(req.params.workspaceId),
        req.user!.id,
        String(req.params.userId),
        req.body.role
      );
      res.json({ member });
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.delete(
  "/:workspaceId/members/:userId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await removeMember(
        String(req.params.workspaceId),
        req.user!.id,
        String(req.params.userId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.get(
  "/:workspaceId/invitations",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const list = await listWorkspaceInvitations(String(req.params.workspaceId));
      res.json({ invitations: list });
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.post(
  "/:workspaceId/invitations",
  requireWorkspaceRole("admin"),
  validateBody(inviteMemberSchema),
  async (req, res, next) => {
    try {
      const invitation = await inviteMember(
        String(req.params.workspaceId),
        req.user!.id,
        req.user!.subscriptionTier,
        req.body
      );
      res.status(201).json({ invitation });
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.delete(
  "/:workspaceId/invitations/:invitationId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await revokeInvitation(
        String(req.params.workspaceId),
        String(req.params.invitationId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

workspacesRouter.get(
  "/:workspaceId/audit-logs",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const logs = await getWorkspaceAuditLogs(String(req.params.workspaceId));
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  }
);

import { AppError } from "@spendwise/shared";
import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../../middleware/auth.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  deleteAttachment,
  downloadAttachment,
  listTransactionAttachments,
  uploadAttachment,
} from "./attachments.service.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError("Only JPG, PNG, WebP, or PDF receipts are allowed", 400, "INVALID_FILE_TYPE"));
    }
  },
});

export const attachmentsRouter = Router({ mergeParams: true });

attachmentsRouter.use(requireAuth);

attachmentsRouter.get(
  "/transactions/:transactionId/attachments",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const items = await listTransactionAttachments(
        req.workspaceId!,
        String(req.params.transactionId)
      );
      res.json({ attachments: items });
    } catch (err) {
      next(err);
    }
  }
);

attachmentsRouter.post(
  "/transactions/:transactionId/attachments",
  requireWorkspaceRole("editor"),
  upload.single("file"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        throw new AppError("Receipt file is required", 400, "FILE_REQUIRED");
      }
      const attachment = await uploadAttachment(
        req.workspaceId!,
        String(req.params.transactionId),
        req.user!.id,
        req.user!.subscriptionTier,
        req.file
      );
      res.status(201).json({ attachment });
    } catch (err) {
      next(err);
    }
  }
);

attachmentsRouter.get(
  "/attachments/:attachmentId/download",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const { attachment, buffer } = await downloadAttachment(
        req.workspaceId!,
        String(req.params.attachmentId)
      );
      res.setHeader("Content-Type", attachment.mimeType);
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${attachment.fileName}"`
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }
);

attachmentsRouter.delete(
  "/attachments/:attachmentId",
  requireWorkspaceRole("editor"),
  async (req, res, next) => {
    try {
      const result = await deleteAttachment(
        req.workspaceId!,
        String(req.params.attachmentId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

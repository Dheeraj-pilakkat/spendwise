import { and, attachments, db, eq, sql, transactions } from "@spendwise/database";
import { AppError, generateId, PLAN_LIMITS } from "@spendwise/shared";
import type { SubscriptionTier } from "@spendwise/types";
import path from "node:path";
import { deleteObject, getObjectBuffer, putObject } from "../../config/storage.js";

export async function listTransactionAttachments(
  workspaceId: string,
  transactionId: string
) {
  const rows = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.workspaceId, workspaceId),
        eq(attachments.transactionId, transactionId)
      )
    );

  return rows.map((a) => ({
    ...a,
    createdAt: a.createdAt.toISOString(),
  }));
}

export async function uploadAttachment(
  workspaceId: string,
  transactionId: string,
  userId: string,
  tier: SubscriptionTier,
  file: { originalname: string; mimetype: string; size: number; buffer: Buffer }
) {
  const [tx] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.id, transactionId),
        eq(transactions.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (!tx) {
    throw new AppError("Transaction not found", 404, "TRANSACTION_NOT_FOUND");
  }

  const [usage] = await db
    .select({
      totalBytes: sql<number>`coalesce(sum(${attachments.sizeBytes}), 0)::int`,
    })
    .from(attachments)
    .where(eq(attachments.uploadedById, userId));

  const maxBytes = PLAN_LIMITS[tier].maxAttachmentMb * 1024 * 1024;
  if ((usage?.totalBytes ?? 0) + file.size > maxBytes) {
    throw new AppError(
      `Storage quota exceeded (${PLAN_LIMITS[tier].maxAttachmentMb} MB on ${tier} plan)`,
      403,
      "PLAN_LIMIT_REACHED"
    );
  }

  const ext = path.extname(file.originalname).slice(0, 12);
  const id = generateId();
  const storageKey = `${workspaceId}/${transactionId}/${id}${ext}`;

  await putObject(storageKey, file.buffer, file.mimetype);

  const [created] = await db
    .insert(attachments)
    .values({
      id,
      workspaceId,
      transactionId,
      uploadedById: userId,
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storageKey,
    })
    .returning();

  return {
    ...created!,
    createdAt: created!.createdAt.toISOString(),
  };
}

export async function downloadAttachment(workspaceId: string, attachmentId: string) {
  const [att] = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.id, attachmentId),
        eq(attachments.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (!att) throw new AppError("Attachment not found", 404, "NOT_FOUND");

  const buffer = await getObjectBuffer(att.storageKey);
  return { attachment: att, buffer };
}

export async function deleteAttachment(workspaceId: string, attachmentId: string) {
  const [att] = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.id, attachmentId),
        eq(attachments.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (!att) throw new AppError("Attachment not found", 404, "NOT_FOUND");

  await deleteObject(att.storageKey);
  await db.delete(attachments).where(eq(attachments.id, attachmentId));
  return { deleted: true, id: attachmentId };
}

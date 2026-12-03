import { and, asc, categories, db, eq, isNull, sql } from "@spendwise/database";
import { AppError, generateId } from "@spendwise/shared";
import type { CategoryType } from "@spendwise/types";

export async function listCategories(workspaceId: string) {
  const rows = await db
    .select()
    .from(categories)
    .where(and(eq(categories.workspaceId, workspaceId), isNull(categories.deletedAt)))
    .orderBy(asc(categories.name));

  return rows.map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    deletedAt: c.deletedAt?.toISOString() ?? null,
  }));
}

export async function createCategory(
  workspaceId: string,
  input: {
    id?: string;
    name: string;
    type: CategoryType;
    color: string;
    icon: string;
  }
) {
  const [created] = await db
    .insert(categories)
    .values({
      id: input.id ?? generateId(),
      workspaceId,
      name: input.name,
      type: input.type,
      color: input.color,
      icon: input.icon,
      isDefault: false,
    })
    .returning();

  return {
    ...created!,
    createdAt: created!.createdAt.toISOString(),
    updatedAt: created!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function updateCategory(
  workspaceId: string,
  categoryId: string,
  input: Partial<{ name: string; type: CategoryType; color: string; icon: string }>
) {
  const [existing] = await db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.id, categoryId),
        eq(categories.workspaceId, workspaceId),
        isNull(categories.deletedAt)
      )
    )
    .limit(1);

  if (!existing) throw new AppError("Category not found", 404, "NOT_FOUND");

  const [updated] = await db
    .update(categories)
    .set({ ...input, version: existing.version + 1, updatedAt: new Date() })
    .where(eq(categories.id, categoryId))
    .returning();

  return {
    ...updated!,
    createdAt: updated!.createdAt.toISOString(),
    updatedAt: updated!.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export async function deleteCategory(workspaceId: string, categoryId: string) {
  const now = new Date();
  const [updated] = await db
    .update(categories)
    .set({
      deletedAt: now,
      updatedAt: now,
      version: sql`${categories.version} + 1`,
    })
    .where(
      and(
        eq(categories.id, categoryId),
        eq(categories.workspaceId, workspaceId),
        isNull(categories.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new AppError("Category not found", 404, "NOT_FOUND");
  return { deleted: true, id: categoryId };
}

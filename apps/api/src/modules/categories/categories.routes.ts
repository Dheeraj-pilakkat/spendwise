import { createCategorySchema, updateCategorySchema } from "@spendwise/validation";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { requireWorkspaceRole } from "../../middleware/workspace.js";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./categories.service.js";

export const categoriesRouter = Router({ mergeParams: true });

categoriesRouter.use(requireAuth);

categoriesRouter.get(
  "/",
  requireWorkspaceRole("viewer"),
  async (req, res, next) => {
    try {
      const items = await listCategories(req.workspaceId!);
      res.json({ categories: items });
    } catch (err) {
      next(err);
    }
  }
);

categoriesRouter.post(
  "/",
  requireWorkspaceRole("editor"),
  validateBody(createCategorySchema),
  async (req, res, next) => {
    try {
      const category = await createCategory(req.workspaceId!, req.body);
      res.status(201).json({ category });
    } catch (err) {
      next(err);
    }
  }
);

categoriesRouter.patch(
  "/:categoryId",
  requireWorkspaceRole("editor"),
  validateBody(updateCategorySchema),
  async (req, res, next) => {
    try {
      const category = await updateCategory(
        req.workspaceId!,
        String(req.params.categoryId),
        req.body
      );
      res.json({ category });
    } catch (err) {
      next(err);
    }
  }
);

categoriesRouter.delete(
  "/:categoryId",
  requireWorkspaceRole("admin"),
  async (req, res, next) => {
    try {
      const result = await deleteCategory(
        req.workspaceId!,
        String(req.params.categoryId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

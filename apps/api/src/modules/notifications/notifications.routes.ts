import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.service.js";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res, next) => {
  try {
    const result = await listNotifications(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/:notificationId/read", async (req, res, next) => {
  try {
    const result = await markNotificationRead(
      req.user!.id,
      String(req.params.notificationId)
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/read-all", async (req, res, next) => {
  try {
    const result = await markAllNotificationsRead(req.user!.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

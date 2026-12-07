const express = require("express");

const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");

const {
  getUserNotifications,
  markUserNotificationAsRead,
  markAllUserNotificationsAsRead,
  deleteUserNotification,
  deleteAllUserNotifications,
} = require("../controllers/userNotificationController");

// ==========================================
// GET USER NOTIFICATIONS
// GET /api/user-notifications
// ==========================================
router.get(
  "/",
  authMiddleware,
  getUserNotifications
);

// ==========================================
// MARK SINGLE AS READ
// PATCH /api/user-notifications/:id/read
// ==========================================
router.patch(
  "/:id/read",
  authMiddleware,
  markUserNotificationAsRead
);

// ==========================================
// MARK ALL AS READ
// PATCH /api/user-notifications/read-all
// ==========================================
router.patch(
  "/read-all",
  authMiddleware,
  markAllUserNotificationsAsRead
);

// ==========================================
// DELETE ALL NOTIFICATIONS (of the logged-in user)
// DELETE /api/user-notifications
// ==========================================
router.delete("/", authMiddleware, deleteAllUserNotifications);

// ==========================================
// DELETE NOTIFICATION
// DELETE /api/user-notifications/:id
// ==========================================
router.delete(
  "/:id",
  authMiddleware,
  deleteUserNotification
);

module.exports = router;
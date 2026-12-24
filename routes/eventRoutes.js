const express = require("express");
const eventController = require("../controllers/eventController");
const { authenticate, authorizeRoles } = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("organizer"),
  eventController.createEvent
);

router.put(
  "/:id",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  eventController.updateEvent
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  eventController.updateEventStatus
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  eventController.deleteEvent
);

module.exports = router;

const express = require("express");
const eventController = require("../controllers/eventController");
const registrationController = require("../controllers/registrationController");
const announcementRoutes = require("./announcementRoutes");
const {
  authenticate,
  optionalAuthenticate,
  authorizeRoles,
} = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.get("/", optionalAuthenticate, eventController.listEvents);

router.use("/:eventId/announcements", announcementRoutes);

router.get(
  "/:id/registrations",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  registrationController.listEventRegistrations
);

router.get(
  "/:id",
  optionalAuthenticate,
  validateUuidParam("id"),
  eventController.getEventById
);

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

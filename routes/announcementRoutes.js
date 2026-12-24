const express = require("express");
const announcementController = require("../controllers/announcementController");
const {
  authenticate,
  optionalAuthenticate,
  authorizeRoles,
} = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router({ mergeParams: true });

router.get(
  "/",
  optionalAuthenticate,
  validateUuidParam("eventId"),
  announcementController.listEventAnnouncements
);

router.get(
  "/:announcementId",
  optionalAuthenticate,
  validateUuidParam("eventId", "announcementId"),
  announcementController.getEventAnnouncementById
);

router.post(
  "/",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("eventId"),
  announcementController.createAnnouncement
);

router.put(
  "/:announcementId",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("eventId", "announcementId"),
  announcementController.updateAnnouncement
);

router.delete(
  "/:announcementId",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("eventId", "announcementId"),
  announcementController.deleteAnnouncement
);

module.exports = router;

const express = require("express");
const registrationController = require("../controllers/registrationController");
const { authenticate, authorizeRoles } = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.get(
  "/my",
  authenticate,
  authorizeRoles("participant"),
  registrationController.listMyRegistrations
);

router.post(
  "/",
  authenticate,
  authorizeRoles("participant"),
  registrationController.registerToEvent
);

router.post(
  "/check-in",
  authenticate,
  authorizeRoles("organizer"),
  registrationController.checkInByTicketCode
);

router.get(
  "/:id",
  authenticate,
  validateUuidParam("id"),
  registrationController.getRegistrationById
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("participant"),
  validateUuidParam("id"),
  registrationController.cancelRegistration
);

router.patch(
  "/:id/check-in",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  registrationController.checkInById
);

module.exports = router;

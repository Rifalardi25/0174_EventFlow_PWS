const express = require("express");
const registrationController = require("../controllers/registrationController");
const { authenticate, authorizeRoles } = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("participant"),
  registrationController.registerToEvent
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("participant"),
  validateUuidParam("id"),
  registrationController.cancelRegistration
);

module.exports = router;

const express = require("express");
const dashboardController = require("../controllers/dashboardController");
const { authenticate, authorizeRoles } = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.get(
  "/overview",
  authenticate,
  authorizeRoles("organizer"),
  dashboardController.getOrganizerOverview
);

router.get(
  "/events/:id/analytics",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  dashboardController.getEventAnalytics
);

module.exports = router;

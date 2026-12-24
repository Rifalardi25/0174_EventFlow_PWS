const express = require("express");
const userController = require("../controllers/userController");
const { authenticate, authorizeRoles } = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.get("/profile", authenticate, userController.getMyProfile);
router.put("/profile", authenticate, userController.updateMyProfile);
router.patch("/password", authenticate, userController.changeMyPassword);

router.get(
  "/",
  authenticate,
  authorizeRoles("organizer"),
  userController.listUsers
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  userController.updateUserStatus
);

module.exports = router;

const express = require("express");
const categoryController = require("../controllers/categoryController");
const { authenticate, authorizeRoles } = require("../middlewares/auth");
const validateUuidParam = require("../middlewares/validateUuid");

const router = express.Router();

router.get("/", categoryController.listCategories);
router.get("/:id", validateUuidParam("id"), categoryController.getCategoryById);

router.post(
  "/",
  authenticate,
  authorizeRoles("organizer"),
  categoryController.createCategory
);

router.put(
  "/:id",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  categoryController.updateCategory
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("organizer"),
  validateUuidParam("id"),
  categoryController.deleteCategory
);

module.exports = router;

const express = require("express");
const authRoutes = require("./authRoutes");
const categoryRoutes = require("./categoryRoutes");
const eventRoutes = require("./eventRoutes");
const registrationRoutes = require("./registrationRoutes");
const userRoutes = require("./userRoutes");
const dashboardRoutes = require("./dashboardRoutes");
const assistantRoutes = require("./assistantRoutes");
const { noStoreCache } = require("../middlewares/security");
const { sendSuccess } = require("../utils/response");

const router = express.Router();

router.get("/health", (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: "EventFlow API berjalan dengan normal",
    data: {
      status: "ok",
      environment: process.env.NODE_ENV || "development",
      timestamp: new Date().toISOString(),
    },
  });
});

router.use("/auth", noStoreCache, authRoutes);
router.use("/categories", categoryRoutes);
router.use("/events", eventRoutes);
router.use("/registrations", noStoreCache, registrationRoutes);
router.use("/users", noStoreCache, userRoutes);
router.use("/dashboard", noStoreCache, dashboardRoutes);
router.use("/assistant", noStoreCache, assistantRoutes);

module.exports = router;
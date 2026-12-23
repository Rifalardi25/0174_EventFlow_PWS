const express = require("express");
const authRoutes = require("./authRoutes");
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

router.use("/auth", authRoutes);

module.exports = router;

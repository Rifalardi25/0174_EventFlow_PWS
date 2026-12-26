const db = require("../models");

function shouldSyncOnStart() {
  const raw = process.env.DB_SYNC_ON_START;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return true;
  }

  const normalized = String(raw).trim().toLowerCase();
  return !["false", "0", "no"].includes(normalized);
}

async function connectDatabase() {
  try {
    await db.sequelize.authenticate();
    console.log("Database connected successfully");

    if (!shouldSyncOnStart()) {
      console.log("Database synchronization skipped (DB_SYNC_ON_START=false)");
      return;
    }

    const isProduction = process.env.NODE_ENV === "production";
    await db.sequelize.sync(isProduction ? {} : { alter: true });
    console.log("Database synchronized successfully");
  } catch (err) {
    console.error("Database connection failed:", err.message);
    throw err;
  }
}

module.exports = connectDatabase;

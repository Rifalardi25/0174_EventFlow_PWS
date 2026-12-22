const db = require("../models");

async function connectDatabase() {
  try {
    await db.sequelize.authenticate();
    console.log("Database connected successfully");

    const isProduction = process.env.NODE_ENV === "production";
    await db.sequelize.sync(isProduction ? {} : { alter: true });
    console.log("Database synchronized successfully");
  } catch (err) {
    console.error("Database connection failed:", err.message);
    throw err;
  }
}

module.exports = connectDatabase;

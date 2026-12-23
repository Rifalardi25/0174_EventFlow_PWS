require("dotenv").config();
const db = require("../models");
const seedOrganizer = require("./seedOrganizer");
const seedCategories = require("./seedCategories");

async function runAllSeeders() {
  const organizerResult = await seedOrganizer();
  const categoryResult = await seedCategories({ skipSync: true });

  return {
    organizer: organizerResult,
    categories: categoryResult,
  };
}

if (require.main === module) {
  (async () => {
    let exitCode = 0;
    try {
      await runAllSeeders();
      console.log("Seluruh seeder EventFlow berhasil dijalankan.");
    } catch (err) {
      console.error("Eksekusi seeder gagal:", err.message);
      exitCode = 1;
    } finally {
      await db.sequelize.close().catch(() => {});
      process.exit(exitCode);
    }
  })();
}

module.exports = runAllSeeders;

require("dotenv").config();
const bcrypt = require("bcrypt");
const db = require("../models");
const { isValidEmail } = require("../utils/validator");

async function seedOrganizer() {
  const name = (process.env.SEED_ORGANIZER_NAME || "").trim();
  const email = (process.env.SEED_ORGANIZER_EMAIL || "").trim().toLowerCase();
  const password = process.env.SEED_ORGANIZER_PASSWORD || "";

  if (!name || !email || !password) {
    throw new Error(
      "Variabel SEED_ORGANIZER_NAME, SEED_ORGANIZER_EMAIL, dan SEED_ORGANIZER_PASSWORD wajib diatur di .env"
    );
  }

  if (!isValidEmail(email)) {
    throw new Error("Format SEED_ORGANIZER_EMAIL tidak valid");
  }

  if (password.length < 8) {
    throw new Error("SEED_ORGANIZER_PASSWORD minimal harus 8 karakter");
  }

  await db.sequelize.authenticate();
  await db.sequelize.sync();

  const existingUser = await db.User.findOne({ where: { email } });

  if (existingUser) {
    if (existingUser.role !== "organizer") {
      throw new Error(
        `Email ${email} sudah terdaftar dengan role ${existingUser.role}. Gunakan email lain untuk SEED_ORGANIZER_EMAIL.`
      );
    }

    console.log(
      `Akun organizer (${email}) sudah tersedia. Seeder dilewati agar tetap idempotent.`
    );
    return { created: false, user: existingUser };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const organizer = await db.User.create({
    full_name: name,
    email,
    password_hash: passwordHash,
    role: "organizer",
    is_active: true,
  });

  console.log(
    `Akun organizer awal berhasil dibuat: ${organizer.email} (id: ${organizer.id})`
  );
  return { created: true, user: organizer };
}

if (require.main === module) {
  (async () => {
    let exitCode = 0;
    try {
      await seedOrganizer();
    } catch (err) {
      console.error("Seeder organizer gagal:", err.message);
      exitCode = 1;
    } finally {
      await db.sequelize.close().catch(() => {});
      process.exit(exitCode);
    }
  })();
}

module.exports = seedOrganizer;

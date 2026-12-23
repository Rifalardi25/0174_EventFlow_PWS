require("dotenv").config();
const { Op, fn, col, where: sqlWhere } = require("sequelize");
const db = require("../models");
const { slugify } = require("../utils/validator");

const DEFAULT_CATEGORIES = [
  {
    name: "Seminar",
    description:
      "Kegiatan pemaparan materi akademik, riset, dan wawasan profesional bersama narasumber.",
  },
  {
    name: "Workshop",
    description:
      "Sesi praktik langsung untuk mengasah keterampilan teknis maupun non-teknis peserta.",
  },
  {
    name: "Webinar",
    description:
      "Diskusi dan pembelajaran daring interaktif yang dapat diikuti dari berbagai lokasi.",
  },
  {
    name: "Kompetisi",
    description:
      "Ajang perlombaan karya ilmiah, hackathon, bisnis, maupun kreativitas mahasiswa.",
  },
  {
    name: "Pelatihan",
    description:
      "Program peningkatan kompetensi terstruktur dengan kurikulum dan pendampingan khusus.",
  },
  {
    name: "Talkshow",
    description:
      "Bincang santai dan tanya jawab inspiratif bersama praktisi, alumni, atau tokoh publik.",
  },
];

async function seedCategories({ skipSync = false } = {}) {
  if (!skipSync) {
    await db.sequelize.authenticate();
    await db.sequelize.sync();
  }

  const summary = {
    created: [],
    skipped: [],
  };

  for (const item of DEFAULT_CATEGORIES) {
    const name = item.name.trim();
    const slug = slugify(name);

    const existing = await db.Category.findOne({
      where: {
        [Op.or]: [
          sqlWhere(fn("LOWER", col("name")), name.toLowerCase()),
          { slug },
        ],
      },
      attributes: ["id", "name", "slug"],
    });

    if (existing) {
      summary.skipped.push(existing.slug);
      continue;
    }

    const created = await db.Category.create({
      name,
      slug,
      description: item.description,
    });

    summary.created.push(created.slug);
  }

  console.log(
    `Seeder kategori selesai: ${summary.created.length} dibuat, ${summary.skipped.length} dilewati.`
  );

  return summary;
}

if (require.main === module) {
  (async () => {
    let exitCode = 0;
    try {
      await seedCategories();
    } catch (err) {
      console.error("Seeder kategori gagal:", err.message);
      exitCode = 1;
    } finally {
      await db.sequelize.close().catch(() => {});
      process.exit(exitCode);
    }
  })();
}

module.exports = seedCategories;

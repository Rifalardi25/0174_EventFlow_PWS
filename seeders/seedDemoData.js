require("dotenv").config();
const bcrypt = require("bcrypt");
const { Op } = require("sequelize");
const db = require("../models");
const runAllSeeders = require("./index");

const DAY_MS = 86400000;
const HOUR_MS = 3600000;
const DEMO_PARTICIPANT_PASSWORD = "Participant123!";

const DEMO_PARTICIPANTS = [
  {
    full_name: "Raka Pratama",
    email: "raka.pratama@eventflow.id",
    nim_or_id: "20230140001",
    phone_number: "+6281234000001",
  },
  {
    full_name: "Nadia Kusuma",
    email: "nadia.kusuma@eventflow.id",
    nim_or_id: "20230140002",
    phone_number: "+6281234000002",
  },
  {
    full_name: "Dimas Saputra",
    email: "dimas.saputra@eventflow.id",
    nim_or_id: "20230140003",
    phone_number: "+6281234000003",
  },
];

function buildDemoEvents(nowMs) {
  return [
    {
      categorySlug: "workshop",
      title: "Workshop REST API Modern dengan Node.js dan PostgreSQL",
      slug: "demo-workshop-rest-api-nodejs",
      description:
        "Sesi praktik membangun REST API modular menggunakan Express, Sequelize, autentikasi JWT, dan transaksi PostgreSQL anti-overbooking.",
      location: "Lab Rekayasa Perangkat Lunak Gedung F Lt. 3",
      event_type: "hybrid",
      start_time: new Date(nowMs + 7 * DAY_MS),
      end_time: new Date(nowMs + 7 * DAY_MS + 3 * HOUR_MS),
      registration_deadline: new Date(nowMs + 5 * DAY_MS),
      quota: 50,
      status: "open",
    },
    {
      categorySlug: "seminar",
      title: "Seminar Nasional Arsitektur AI untuk Mahasiswa Kampus",
      slug: "demo-seminar-ai-kampus-2026",
      description:
        "Pemaparan tren rekayasa kecerdasan buatan, evaluasi model, serta peluang karier teknologi bersama praktisi industri.",
      location: "Auditorium Utama Kampus Terpadu",
      event_type: "offline",
      start_time: new Date(nowMs + 14 * DAY_MS),
      end_time: new Date(nowMs + 14 * DAY_MS + 4 * HOUR_MS),
      registration_deadline: new Date(nowMs + 12 * DAY_MS),
      quota: 120,
      status: "open",
    },
    {
      categorySlug: "webinar",
      title: "Webinar Keamanan Cloud dan Pengelolaan Akses API",
      slug: "demo-webinar-cloud-security",
      description:
        "Diskusi daring mengenai mitigasi celah BOLA, rotasi refresh token, serta praktik terbaik pengamanan layanan cloud.",
      location: "Zoom Meeting (Tautan di Pengumuman Peserta)",
      event_type: "online",
      start_time: new Date(nowMs + 2 * DAY_MS),
      end_time: new Date(nowMs + 2 * DAY_MS + 2 * HOUR_MS),
      registration_deadline: new Date(nowMs - 1 * DAY_MS),
      quota: 80,
      status: "closed",
    },
    {
      categorySlug: "kompetisi",
      title: "Kompetisi Hackathon Inovasi Digital Kampus",
      slug: "demo-kompetisi-hackathon-kampus",
      description:
        "Ajang kolaborasi pengembangan prototipe aplikasi solusi kampus selama satu hari penuh bersama mentor industri.",
      location: "Hall Sportorium Kampus",
      event_type: "offline",
      start_time: new Date(nowMs - 7 * DAY_MS),
      end_time: new Date(nowMs - 7 * DAY_MS + 6 * HOUR_MS),
      registration_deadline: new Date(nowMs - 10 * DAY_MS),
      quota: 40,
      status: "completed",
    },
    {
      categorySlug: "pelatihan",
      title: "Pelatihan Desain Antarmuka Mobile Responsif",
      slug: "demo-pelatihan-ui-ux-mobile",
      description:
        "Rancangan program pelatihan intensif penyusunan sistem desain dan prototipe antarmuka aplikasi mobile.",
      location: "Ruang Studio Desain Gedung D",
      event_type: "hybrid",
      start_time: new Date(nowMs + 21 * DAY_MS),
      end_time: new Date(nowMs + 21 * DAY_MS + 3 * HOUR_MS),
      registration_deadline: new Date(nowMs + 18 * DAY_MS),
      quota: 30,
      status: "draft",
    },
  ];
}

function buildDemoRegistrations(nowMs) {
  return [
    {
      eventSlug: "demo-workshop-rest-api-nodejs",
      participantEmail: "raka.pratama@eventflow.id",
      ticket_code: "EF-DEMO-WS01",
      status: "registered",
      notes: "Membawa laptop pribadi dengan Node.js terpasang.",
      registered_at: new Date(nowMs - 3 * DAY_MS),
      checked_in_at: null,
    },
    {
      eventSlug: "demo-workshop-rest-api-nodejs",
      participantEmail: "nadia.kusuma@eventflow.id",
      ticket_code: "EF-DEMO-WS02",
      status: "registered",
      notes: "Mengikuti sesi secara daring.",
      registered_at: new Date(nowMs - 1 * DAY_MS),
      checked_in_at: null,
    },
    {
      eventSlug: "demo-workshop-rest-api-nodejs",
      participantEmail: "dimas.saputra@eventflow.id",
      ticket_code: "EF-DEMO-WS03",
      status: "cancelled",
      notes: "Jadwal bentrok dengan praktikum wajib.",
      registered_at: new Date(nowMs - 2 * DAY_MS),
      checked_in_at: null,
    },
    {
      eventSlug: "demo-seminar-ai-kampus-2026",
      participantEmail: "raka.pratama@eventflow.id",
      ticket_code: "EF-DEMO-SM01",
      status: "registered",
      notes: "Tertarik pada sesi tanya jawab studi kasus industri.",
      registered_at: new Date(nowMs - 2 * DAY_MS),
      checked_in_at: null,
    },
    {
      eventSlug: "demo-kompetisi-hackathon-kampus",
      participantEmail: "raka.pratama@eventflow.id",
      ticket_code: "EF-DEMO-HK01",
      status: "attended",
      notes: "Tim Alpha divisi backend.",
      registered_at: new Date(nowMs - 12 * DAY_MS),
      checked_in_at: new Date(nowMs - 7 * DAY_MS + 900000),
    },
    {
      eventSlug: "demo-kompetisi-hackathon-kampus",
      participantEmail: "nadia.kusuma@eventflow.id",
      ticket_code: "EF-DEMO-HK02",
      status: "attended",
      notes: "Tim Alpha divisi UI/UX.",
      registered_at: new Date(nowMs - 11 * DAY_MS),
      checked_in_at: new Date(nowMs - 7 * DAY_MS + 1800000),
    },
    {
      eventSlug: "demo-kompetisi-hackathon-kampus",
      participantEmail: "dimas.saputra@eventflow.id",
      ticket_code: "EF-DEMO-HK03",
      status: "registered",
      notes: "Tim Beta divisi mobile.",
      registered_at: new Date(nowMs - 11 * DAY_MS + 3600000),
      checked_in_at: null,
    },
  ];
}

function buildDemoAnnouncements(nowMs) {
  return [
    {
      eventSlug: "demo-workshop-rest-api-nodejs",
      title: "Persiapan Laptop dan Node.js Sebelum Workshop",
      content:
        "Peserta dimohon memasang Node.js versi LTS, VS Code, serta Postman sebelum hari pelaksanaan agar sesi praktik langsung berjalan lancar.",
      is_pinned: true,
      published_at: new Date(nowMs - 2 * DAY_MS),
    },
    {
      eventSlug: "demo-workshop-rest-api-nodejs",
      title: "Informasi Akses Ruangan dan Tautan Daring",
      content:
        "Ruangan dibuka 30 menit sebelum acara dimulai. Tautan ruang daring akan aktif 15 menit menjelang sesi pembukaan.",
      is_pinned: false,
      published_at: new Date(nowMs - 1 * DAY_MS),
    },
    {
      eventSlug: "demo-seminar-ai-kampus-2026",
      title: "Ketentuan Registrasi Ulang dan Penunjukan Kode Tiket",
      content:
        "Siapkan kode tiket digital EventFlow serta Kartu Tanda Mahasiswa pada meja registrasi di lobi utama auditorium.",
      is_pinned: true,
      published_at: new Date(nowMs - 1 * DAY_MS),
    },
    {
      eventSlug: "demo-kompetisi-hackathon-kampus",
      title: "Sertifikat dan Dokumentasi Hackathon Sudah Tersedia",
      content:
        "Terima kasih atas partisipasi seluruh tim. E-sertifikat bagi peserta yang telah melakukan check-in kini sudah dapat diunduh melalui portal panitia.",
      is_pinned: true,
      published_at: new Date(nowMs - 5 * DAY_MS),
    },
  ];
}

async function seedDemoData() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEMO_SEED !== "true"
  ) {
    throw new Error(
      "Seeder demo diblokir pada NODE_ENV=production. Atur ALLOW_DEMO_SEED=true jika memang diperlukan."
    );
  }

  const baseResult = await runAllSeeders();
  const organizer = baseResult.organizer.user;

  const categories = await db.Category.findAll({
    attributes: ["id", "slug"],
  });
  const categoryBySlug = new Map(categories.map((cat) => [cat.slug, cat]));

  const summary = {
    users: { created: 0, skipped: 0 },
    events: { created: 0, skipped: 0 },
    registrations: { created: 0, skipped: 0 },
    announcements: { created: 0, skipped: 0 },
  };

  const participantPasswordHash = await bcrypt.hash(
    DEMO_PARTICIPANT_PASSWORD,
    10
  );
  const participantByEmail = new Map();

  for (const item of DEMO_PARTICIPANTS) {
    const email = item.email.toLowerCase();
    const existing = await db.User.findOne({
      where: {
        [Op.or]: [{ email }, { nim_or_id: item.nim_or_id }],
      },
    });

    if (existing) {
      participantByEmail.set(email, existing);
      summary.users.skipped += 1;
      continue;
    }

    const created = await db.User.create({
      full_name: item.full_name,
      email,
      password_hash: participantPasswordHash,
      nim_or_id: item.nim_or_id,
      phone_number: item.phone_number,
      role: "participant",
      is_active: true,
    });

    participantByEmail.set(email, created);
    summary.users.created += 1;
  }

  const nowMs = Date.now();
  const eventBySlug = new Map();

  for (const item of buildDemoEvents(nowMs)) {
    const category = categoryBySlug.get(item.categorySlug);
    if (!category) {
      throw new Error(
        `Kategori dengan slug '${item.categorySlug}' tidak ditemukan. Jalankan seeder dasar terlebih dahulu.`
      );
    }

    const existing = await db.Event.findOne({
      where: { slug: item.slug },
    });

    if (existing) {
      eventBySlug.set(item.slug, existing);
      summary.events.skipped += 1;
      continue;
    }

    const created = await db.Event.create({
      category_id: category.id,
      organizer_id: organizer.id,
      title: item.title,
      slug: item.slug,
      description: item.description,
      location: item.location,
      event_type: item.event_type,
      start_time: item.start_time,
      end_time: item.end_time,
      registration_deadline: item.registration_deadline,
      quota: item.quota,
      status: item.status,
    });

    eventBySlug.set(item.slug, created);
    summary.events.created += 1;
  }

  for (const item of buildDemoRegistrations(nowMs)) {
    const event = eventBySlug.get(item.eventSlug);
    const participant = participantByEmail.get(
      item.participantEmail.toLowerCase()
    );

    if (!event || !participant) {
      continue;
    }

    const existing = await db.Registration.findOne({
      where: {
        [Op.or]: [
          { user_id: participant.id, event_id: event.id },
          { ticket_code: item.ticket_code },
        ],
      },
      attributes: ["id"],
    });

    if (existing) {
      summary.registrations.skipped += 1;
      continue;
    }

    await db.Registration.create({
      user_id: participant.id,
      event_id: event.id,
      ticket_code: item.ticket_code,
      status: item.status,
      notes: item.notes,
      registered_at: item.registered_at,
      checked_in_at: item.checked_in_at,
    });

    summary.registrations.created += 1;
  }

  for (const item of buildDemoAnnouncements(nowMs)) {
    const event = eventBySlug.get(item.eventSlug);
    if (!event) {
      continue;
    }

    const existing = await db.Announcement.findOne({
      where: {
        event_id: event.id,
        title: item.title,
      },
      attributes: ["id"],
    });

    if (existing) {
      summary.announcements.skipped += 1;
      continue;
    }

    await db.Announcement.create({
      event_id: event.id,
      created_by: organizer.id,
      title: item.title,
      content: item.content,
      is_pinned: item.is_pinned,
      published_at: item.published_at,
    });

    summary.announcements.created += 1;
  }

  console.log("Seeder data demo selesai:", JSON.stringify(summary));
  return summary;
}

if (require.main === module) {
  (async () => {
    let exitCode = 0;
    try {
      await seedDemoData();
    } catch (err) {
      console.error("Seeder data demo gagal:", err.message);
      exitCode = 1;
    } finally {
      await db.sequelize.close().catch(() => {});
      process.exit(exitCode);
    }
  })();
}

module.exports = seedDemoData;

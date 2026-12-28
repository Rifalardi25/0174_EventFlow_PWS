const components = require("./components");
const systemAndAuthPaths = require("./paths/systemAndAuth");
const categoryPaths = require("./paths/categories");
const eventPaths = require("./paths/events");
const announcementPaths = require("./paths/announcements");
const registrationPaths = require("./paths/registrations");
const userPaths = require("./paths/users");
const dashboardPaths = require("./paths/dashboard");
const assistantPaths = require("./paths/assistant");

function buildOpenApiSpec(serverUrl) {
  const servers = [];

  if (serverUrl) {
    servers.push({
      url: serverUrl,
      description: "Active Server",
    });
  } else {
    servers.push({
      url: "http://localhost:3000",
      description: "Local Development Server",
    });
  }

  return {
    openapi: "3.0.3",
    info: {
      title: "EventFlow REST API",
      version: "1.0.0",
      description:
        "REST API manajemen kegiatan kampus (EventFlow) dengan autentikasi JWT + rotasi refresh token, kontrol akses berbasis peran (RBAC), pendaftaran tiket transaksional anti-overbooking, pengumuman tersemat, manajemen akun, analitik dasbor organizer, dan asisten AI Gemini.",
    },
    servers,
    tags: [
      {
        name: "System",
        description: "Informasi layanan dan pemeriksaan kesehatan API",
      },
      {
        name: "Auth",
        description:
          "Registrasi, login, rotasi refresh token, logout, dan profil token aktif",
      },
      {
        name: "Categories",
        description: "Katalog dan pengelolaan kategori event kampus",
      },
      {
        name: "Events",
        description:
          "Katalog event publik, pengelolaan jadwal, kuota, dan transisi status event",
      },
      {
        name: "Announcements",
        description:
          "Pengumuman resmi per event dengan prioritas penyematan (pinned)",
      },
      {
        name: "Registrations",
        description:
          "Pendaftaran tiket transaksional anti-overbooking, riwayat tiket, daftar pendaftar, pembatalan, dan check-in",
      },
      {
        name: "Users",
        description:
          "Manajemen profil mandiri, pergantian password dengan revokasi sesi, daftar akun, dan kontrol status aktif",
      },
      {
        name: "Dashboard",
        description:
          "Ringkasan metrik lintas event dan analitik mendalam khusus organizer",
      },
      {
        name: "Assistant",
        description:
          "Asisten tanya jawab informasi kategori dan event publik berbasis Gemini AI",
      },
    ],
    paths: {
      ...systemAndAuthPaths,
      ...categoryPaths,
      ...eventPaths,
      ...announcementPaths,
      ...registrationPaths,
      ...userPaths,
      ...dashboardPaths,
      ...assistantPaths,
    },
    components,
  };
}

module.exports = {
  buildOpenApiSpec,
};
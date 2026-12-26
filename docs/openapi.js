const components = require("./components");
const systemAndAuthPaths = require("./paths/systemAndAuth");
const categoryPaths = require("./paths/categories");
const eventPaths = require("./paths/events");
const announcementPaths = require("./paths/announcements");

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
        "REST API manajemen kegiatan kampus (EventFlow) dengan autentikasi JWT + rotasi refresh token, kontrol akses berbasis peran (RBAC), pendaftaran tiket transaksional anti-overbooking, pengumuman tersemat, manajemen akun, dan analitik dasbor organizer.",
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
    ],
    paths: {
      ...systemAndAuthPaths,
      ...categoryPaths,
      ...eventPaths,
      ...announcementPaths,
    },
    components,
  };
}

module.exports = {
  buildOpenApiSpec,
};

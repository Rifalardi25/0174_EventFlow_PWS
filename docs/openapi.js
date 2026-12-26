const components = require("./components");
const systemAndAuthPaths = require("./paths/systemAndAuth");
const categoryPaths = require("./paths/categories");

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
      { name: "System", description: "Informasi layanan dan pemeriksaan kesehatan API" },
      { name: "Auth", description: "Registrasi, login, rotasi refresh token, logout, dan profil token aktif" },
      { name: "Categories", description: "Katalog dan pengelolaan kategori event kampus" },
    ],
    paths: {
      ...systemAndAuthPaths,
      ...categoryPaths,
    },
    components,
  };
}

module.exports = {
  buildOpenApiSpec,
};

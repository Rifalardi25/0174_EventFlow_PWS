# EventFlow REST API

EventFlow adalah layanan REST API manajemen kegiatan kampus berbasis **Node.js 22**, **Express 5**, **Sequelize 6**, **PostgreSQL**, dan **Google Gemini AI** (siap pakai bersama **Supabase** dan **Vercel Serverless**). API ini dirancang untuk mengelola seluruh siklus kegiatan kampus mulai dari katalog acara, pendaftaran peserta transaksional anti-overbooking, verifikasi kehadiran (*check-in*), pengumuman tersemat, pengelolaan akun, analitik dasbor panitia, hingga asisten tanya jawab publik berbasis AI.

## Tautan Penting Proyek

- **Production Base URL:** `https://0174-event-flow-pws.vercel.app`
- **Swagger UI (Produksi):** `https://0174-event-flow-pws.vercel.app/api-docs`
- **OpenAPI JSON (Produksi):** `https://0174-event-flow-pws.vercel.app/api-docs.json`
- **Entity Relationship Diagram (ERD):** `[Tempelkan Link Google Docs ERD di sini]`
- **Use Case Diagram:** `[Tempelkan Link Google Docs Use Case Diagram di sini]`

## Progress Pengembangan

Pengembangan EventFlow REST API dilakukan secara bertahap mengikuti arsitektur modular dan standar kualitas produksi dengan rincian fase berikut:

| Fase | Fokus Pengerjaan | Hasil Utama |
| :--- | :--- | :--- |
| **Fase 1: Fondasi & Database** | Inisialisasi Express 5, konfigurasi Sequelize 6, koneksi PostgreSQL, serta pemodelan 5 entitas berbasis UUID | 5 model relasional (`User`, `Category`, `Event`, `Registration`, `Announcement`) dengan 6 relasi 1:M dan kebijakan integritas data |
| **Fase 2: Autentikasi & Keamanan** | Implementasi registrasi, login, rotasi *refresh token* (hash SHA-256), RBAC, proteksi BOLA, serta *middleware* keamanan HTTP | Pagar autentikasi JWT, pemisahan peran (`organizer` dan `participant`), *security headers*, CORS *allowlist*, dan *rate limiter* |
| **Fase 3: Modul Inti & Transaksi** | Pengembangan CRUDS lengkap untuk kategori, event (*state machine*), pengumuman bersarang, profil pengguna, dan pendaftaran transaksional | Pendaftaran anti-overbooking dengan `SELECT ... FOR UPDATE`, isolasi `draft`, pengumuman *pinned*, dan *check-in* tiket |
| **Fase 4: Analitik & Dokumentasi** | Penyusunan agregasi SQL dasbor panitia, spesifikasi OpenAPI 3.0.3 modular, Swagger UI, serta koleksi Postman v2.1 | 2 endpoint analitik bebas N+1, dokumentasi interaktif `/api-docs`, serta skrip *seeder* fondasi dan demo |
| **Fase 5: Pengujian, CI & Deployment** | Pembuatan *unit test*, *contract test*, *integration test* E2E, skrip *preflight*, *live smoke test*, dan GitHub Actions CI | Rilis produksi aktif di Vercel Serverless + Supabase PostgreSQL dengan verifikasi otomatis 8 titik *smoke test* |
| **Fase 6: Integrasi Asisten AI** | Penambahan endpoint `POST /api/assistant/ask` berbasis Google Gemini API dengan instruksi anti-halusinasi dan *database fallback* | Total 38 operasi API aktif di produksi, 40 pengujian unit dan kontrak lulus, serta sinkronisasi OpenAPI dan Postman |

## Ringkasan Fitur Utama

- **Autentikasi JWT dan Rotasi Refresh Token:** Login berbasis *access token* berumur pendek dan *refresh token* yang hash SHA-256-nya disimpan di database. Setiap pembaruan token mencabut token lama secara atomik, sementara *logout*, ganti kata sandi, dan penonaktifan akun langsung menghapus sesi *refresh* aktif.
- **Kontrol Akses Berbasis Peran (RBAC) dan Proteksi BOLA:** Memisahkan hak akses antara tamu publik, `participant`, dan `organizer`. Setiap operasi ubah, hapus, daftar pendaftar, *check-in*, pengumuman, serta analitik memverifikasi kepemilikan *resource* agar panitia atau peserta tidak dapat mengakses data milik pihak lain.
- **Pendaftaran Transaksional Anti-Overbooking:** Proses pendaftaran memakai transaksi PostgreSQL dengan penguncian baris (`SELECT ... FOR UPDATE`) pada data event untuk mencegah perebutan kuota secara paralel. Pembatalan membebaskan kuota kursi, dan pendaftaran ulang pada acara yang sama mengaktifkan kembali baris lama dengan kode tiket baru.
- **Siklus Hidup Event (*State Machine*) dan Isolasi Draft:** Mengatur transisi status `draft`, `open`, `closed`, `completed`, dan `cancelled` secara ketat. Event berstatus `draft` beserta pengumumannya disembunyikan (`404 Not Found`) dari tamu, peserta, dan panitia lain.
- **Pengumuman Bersarang (*Nested Routes*) dan Prioritas Pinned:** Pengelolaan pengumuman berada di bawah `/api/events/{eventId}/announcements` dengan validasi relasi induk-anak, pengurutan pengumuman tersemat di posisi teratas, serta dukungan pengumuman pascaacara untuk informasi sertifikat atau pembatalan.
- **Dasbor Analitik Berbasis Agregasi SQL:** Menghitung rasio keterisian terhadap kuota terpublikasi (mengecualikan `draft` dan `cancelled`), tingkat kehadiran terhadap peserta aktif, tingkat pembatalan, tren pendaftaran harian berbasis zona waktu UTC, serta daftar *check-in* terbaru secara paralel tanpa pola kueri N+1.
- **Asisten AI Gemini dengan Anti-Halusinasi dan Fallback Database:** Endpoint publik `POST /api/assistant/ask` mengambil ringkasan kategori dan acara berstatus `open` dari PostgreSQL lalu menjawab pertanyaan pengguna secara alami lewat Google Gemini API. Jika layanan AI sedang tidak terkonfigurasi, mencapai batas kuota, atau melewati batas waktu tunggu, server tetap membalas `200 OK` memakai ringkasan langsung dari database (*database fallback*).
- **Penguatan Keamanan HTTP Produksi:** Dilengkapi *security headers* (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, dan HSTS khusus HTTPS produksi), *header* `X-Request-Id` tervalidasi, kebijakan `Cache-Control: no-store` pada rute privat dan asisten AI, CORS *allowlist* dinamis, serta *rate limiting* terpisah untuk rute umum, autentikasi, dan asisten AI.
- **Dokumentasi Interaktif OpenAPI 3.0.3 dan Koleksi Postman v2.1:** Menyediakan Swagger UI ringan di `/api-docs`, spesifikasi JSON di `/api-docs.json`, serta koleksi Postman lengkap dengan skrip otomatis penyimpan token dan ID yang diaudit paritasnya terhadap seluruh 38 operasi *endpoint*.

## Arsitektur dan Teknologi

| Lapisan | Teknologi | Peran Utama |
| :--- | :--- | :--- |
| Runtime | Node.js 22.x | Menjalankan server Express, `fetch` bawaan, dan rangkaian uji `node:test` |
| Framework HTTP | Express 5 | *Routing* modular, *middleware* keamanan, dan penanganan galat terpusat |
| ORM & Database | Sequelize 6 + PostgreSQL (`pg`) | Pemodelan relasional berbasis UUID, transaksi penguncian baris, dan agregasi analitik |
| Integrasi AI | Google Gemini API | Asisten informasi kegiatan kampus dengan konteks database dan *database fallback* |
| Keamanan | `jsonwebtoken`, `bcrypt`, `cors` | Autentikasi JWT, *hashing* kata sandi, CORS *allowlist*, dan *rate limiting* |
| Dokumentasi | OpenAPI 3.0.3 + Swagger UI v5 CDN | Spesifikasi modular di `docs/` tanpa membebani *bundle* *serverless* |
| Deployment | Vercel Serverless + Supabase PostgreSQL | Titik masuk `api/index.js` dengan *rewrites* modern pada `vercel.json` |

### Struktur Direktori

```text
.
├── api/
│   └── index.js                 # Titik masuk fungsi serverless Vercel
├── config/
│   ├── config.js                # Profil koneksi development, test, dan production
│   └── db.js                    # Autentikasi dan sinkronisasi database terkendali
├── controllers/                 # Logika bisnis tiap domain (Auth, Category, Event, Registration, Announcement, User, Dashboard, Assistant)
├── docs/
│   ├── components.js            # Skema bersama, parameter, dan respons standar OpenAPI 3.0.3
│   ├── openapi.js               # Perakitan spesifikasi OpenAPI dinamis (28 path, 38 operasi)
│   └── paths/                   # Definisi endpoint per modul termasuk assistant.js
├── middlewares/                 # Autentikasi JWT, RBAC, validasi UUID, keamanan HTTP, dan error handler
├── models/                      # 5 model Sequelize berbasis UUID dimuat statis untuk kompatibilitas bundler Vercel
├── postman/                     # Postman Collection v2.1 dan file environment lokal serta produksi
├── routes/                      # Router Express modular termasuk assistantRoutes.js dan Swagger UI
├── scripts/                     # Skrip audit pra-rilis (preflight) dan live smoke test pasca-deployment
├── seeders/                     # Seeder fondasi produksi (seed) dan data demo presentasi (seed:demo)
├── services/                    # Integrasi layanan eksternal (geminiService.js untuk panggilan Gemini API dan timeout)
├── tests/
│   ├── unit/                    # Uji unit keamanan, validator, kesiapan serverless, dan layanan Gemini
│   ├── contract/                # Audit kontrak OpenAPI 3.0.3, Postman Collection, dan preflight
│   └── integration/             # Uji integrasi E2E lintas modul terhadap PostgreSQL nyata
├── utils/                       # AppError, helper respons standar, helper JWT, dan validator
├── index.js                     # Aplikasi Express utama
└── vercel.json                  # Konfigurasi routing dan durasi fungsi Vercel
```

### Skema Relasi Basis Data (5 Entitas, 6 Relasi 1:M)

Seluruh relasi kunci asing menerapkan kebijakan `ON DELETE RESTRICT` dan `ON UPDATE CASCADE` untuk menjaga integritas riwayat data (diagram visual ERD lengkap tersedia pada tautan Google Docs di bagian atas):

```text
Category (1) -> (N) Event          [events.category_id]
User     (1) -> (N) Event          [events.organizer_id]
User     (1) -> (N) Registration   [registrations.user_id]
Event    (1) -> (N) Registration   [registrations.event_id]
Event    (1) -> (N) Announcement   [announcements.event_id]
User     (1) -> (N) Announcement   [announcements.created_by]
```

## Instalasi dan Menjalankan Secara Lokal

### 1. Prasyarat

- **Node.js 22.x** dan **npm**
- **PostgreSQL 14+** lokal (atau proyek PostgreSQL di Supabase)
- Kunci API **Google AI Studio (Gemini)** untuk mengaktifkan respons langsung dari model AI (opsional saat pengembangan lokal karena tersedia *database fallback*)

### 2. Kloning dan Instalasi Dependensi

```bash
git clone [https://github.com/Rifalardi25/0174_EventFlow_PWS.git](https://github.com/Rifalardi25/0174_EventFlow_PWS.git)
cd 0174_EventFlow_PWS
npm install
```

### 3. Konfigurasi Lingkungan (`.env`)

Salin templat `.env.example` menjadi `.env` lalu sesuaikan kredensial database lokal, rahasia JWT, serta konfigurasi Gemini AI Anda:

```bash
cp .env.example .env
```

Ringkasan variabel lingkungan utama:

| Variabel | Wajib | Keterangan |
| :--- | :--- | :--- |
| `NODE_ENV` | Opsional | `development`, `test`, atau `production` (bawaan `development`) |
| `PORT` | Opsional | Port server lokal (bawaan `3000`) |
| `DB_USER`, `DB_PASS`, `DB_DATABASE`, `DB_HOST`, `DB_PORT` | Lokal | Kredensial PostgreSQL lokal untuk profil `development` dan `test` |
| `POSTGRES_URL` / `DATABASE_URL` | Produksi | URL koneksi PostgreSQL produksi (disarankan Transaction Pooler Supabase port `6543`) |
| `DB_POOL_MAX`, `DB_SYNC_ON_START` | Produksi | Batas *pool* per instansi *serverless* (bawaan `2`) dan sakelar sinkronisasi tabel awal |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Wajib | Dua string acak panjang yang berbeda untuk menandatangani token akses dan *refresh* |
| `SEED_ORGANIZER_NAME`, `SEED_ORGANIZER_EMAIL`, `SEED_ORGANIZER_PASSWORD` | Seeder | Kredensial akun `organizer` awal yang dibuat secara *idempotent* oleh `npm run seed` |
| `GEMINI_API_KEY` | Fitur AI | Kunci API Google Gemini; jika dikosongkan, asisten otomatis menggunakan *database fallback* |
| `GEMINI_MODEL` | Fitur AI | ID model Gemini pada `POST /api/assistant/ask` (contoh: `gemini-3.5-flash-lite`) |
| `GEMINI_TIMEOUT_MS` | Opsional | Batas waktu tunggu panggilan ke server Gemini dalam milidetik (bawaan `4500`) |
| `CORS_ORIGIN` | Opsional | Gunakan `*` saat pengembangan atau daftar domain dipisahkan koma di produksi |
| `API_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Opsional | Batas permintaan umum (bawaan `200`) dan batas autentikasi (bawaan `15`) per jendela waktu |

### 4. Inisialisasi Data (*Seeding*)

EventFlow memisahkan data fondasi produksi dari data demo agar lingkungan produksi tidak pernah tercemar akun fiktif:

- **Seeder fondasi produksi (aman dijalankan berulang kali):** membuat akun `organizer` awal dari `.env` dan 6 kategori baku (`kompetisi`, `pelatihan`, `seminar`, `talkshow`, `webinar`, `workshop`).

```bash
npm run seed
```

- **Seeder data demo presentasi (diblokir otomatis pada `NODE_ENV=production` kecuali `ALLOW_DEMO_SEED=true`):** menambahkan 3 peserta demo (misalnya `raka.pratama@eventflow.id` dengan kata sandi `Participant123!`), 5 event lintas status, 7 pendaftaran lintas tanggal UTC, dan 4 pengumuman.

```bash
npm run seed:demo
```

### 5. Menjalankan Server

```bash
# Mode pengembangan (auto-reload dengan nodemon)
npm run dev

# Mode standar
npm start
```

Setelah berjalan, buka dokumentasi interaktif Swagger UI pada `http://localhost:3000/api-docs` atau spesifikasi OpenAPI mentah pada `http://localhost:3000/api-docs.json`.

## Daftar Lengkap Endpoint (38 Operasi)

Format respons standar seluruh API mengikuti amplop JSON `{ success, message, data, meta? }` untuk respons berhasil dan `{ success: false, message, errors? }` untuk galat.

### 1. System (2 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Publik | Informasi layanan dasar, versi API, dan tautan `/api/health` serta `/api-docs` |
| `GET` | `/api/health` | Publik | Pemeriksaan status server Express dan kesiapan koneksi PostgreSQL |

### 2. Auth (5 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Publik | Registrasi akun peserta baru (peran terkunci sebagai `participant`) |
| `POST` | `/api/auth/login` | Publik | Login `organizer` atau `participant`, menerbitkan *access* dan *refresh token* |
| `POST` | `/api/auth/refresh` | Publik | Rotasi *refresh token* secara atomik dan pencabutan token lama |
| `POST` | `/api/auth/logout` | Terautentikasi | Logout dan penghapusan `refresh_token_hash` di database |
| `GET` | `/api/auth/me` | Terautentikasi | Mengambil data singkat akun pemilik token aktif |

### 3. Categories (5 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/categories` | Publik | Daftar kategori event dengan pencarian aman dan paginasi |
| `POST` | `/api/categories` | Organizer | Membuat kategori event baru dengan slug otomatis atau kustom |
| `GET` | `/api/categories/{id}` | Publik | Detail satu kategori berdasarkan UUID |
| `PUT` | `/api/categories/{id}` | Organizer | Pembaruan parsial kategori sambil menjaga stabilitas slug lama |
| `DELETE` | `/api/categories/{id}` | Organizer | Menghapus kategori yang belum digunakan oleh event mana pun |

### 4. Events (6 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Opsional Auth | Katalog event dengan filter, pencarian, pengurutan, paginasi, dan isolasi `draft` |
| `POST` | `/api/events` | Organizer | Membuat event baru (`draft` atau `open`) dengan validasi kronologi jadwal |
| `GET` | `/api/events/{id}` | Opsional Auth | Detail event beserta `registered_count` dan `remaining_quota` |
| `PUT` | `/api/events/{id}` | Organizer Pemilik | Memperbarui detail event selama status belum final (`completed`/`cancelled`) |
| `PATCH` | `/api/events/{id}/status` | Organizer Pemilik | Mengubah status siklus hidup event sesuai aturan *state machine* |
| `DELETE` | `/api/events/{id}` | Organizer Pemilik | Menghapus permanen event yang belum memiliki riwayat pendaftaran |

### 5. Announcements (5 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events/{eventId}/announcements` | Opsional Auth | Daftar pengumuman event dengan prioritas `is_pinned` di bagian teratas |
| `POST` | `/api/events/{eventId}/announcements` | Organizer Pemilik | Menerbitkan pengumuman baru pada event terkait |
| `GET` | `/api/events/{eventId}/announcements/{announcementId}` | Opsional Auth | Detail pengumuman dengan validasi kecocokan induk-anak |
| `PUT` | `/api/events/{eventId}/announcements/{announcementId}` | Organizer Pemilik | Memperbarui judul, isi, atau status *pin* pengumuman |
| `DELETE` | `/api/events/{eventId}/announcements/{announcementId}` | Organizer Pemilik | Menghapus pengumuman dari event terkait |

### 6. Registrations (7 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/registrations` | Participant | Mendaftar ke event `open` secara transaksional anti-overbooking |
| `GET` | `/api/registrations/my` | Participant | Riwayat tiket milik peserta aktif dengan pencarian dan filter status |
| `GET` | `/api/registrations/{id}` | Peserta / Organizer Pemilik | Detail satu tiket pendaftaran dengan otorisasi dua peran |
| `GET` | `/api/events/{id}/registrations` | Organizer Pemilik | Daftar pendaftar event beserta ringkasan kuota pada `meta.summary` |
| `PATCH` | `/api/registrations/{id}/cancel` | Participant Pemilik | Membatalkan tiket sebelum acara dimulai untuk membebaskan kuota |
| `PATCH` | `/api/registrations/{id}/check-in` | Organizer Pemilik | Mencatat kehadiran peserta berdasarkan UUID registrasi |
| `POST` | `/api/registrations/check-in` | Organizer Pemilik | Mencatat kehadiran peserta berdasarkan `ticket_code` |

### 7. Users (5 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users/profile` | Terautentikasi | Profil lengkap disertai `activity_summary` kontekstual sesuai peran |
| `PUT` | `/api/users/profile` | Terautentikasi | Memperbarui `full_name`, `nim_or_id`, dan `phone_number` secara aman |
| `PATCH` | `/api/users/password` | Terautentikasi | Mengganti kata sandi dan langsung mencabut seluruh *refresh token* lama |
| `GET` | `/api/users` | Organizer | Daftar akun sistem dengan filter `role`, `is_active`, dan pencarian |
| `PATCH` | `/api/users/{id}/status` | Organizer | Mengaktifkan atau menonaktifkan akun `participant` serta mencabut sesinya |

### 8. Dashboard (2 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/overview` | Organizer | Ringkasan lintas event, `published_quota`, rasio keterisian, *upcoming*, dan *top events* |
| `GET` | `/api/dashboard/events/{id}/analytics` | Organizer Pemilik | Analitik mendalam per event, tren pendaftaran harian UTC, dan 5 *check-in* terbaru |

### 9. Assistant (1 Endpoint)

| Method | Path | Akses | Ringkasan |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/assistant/ask` | Publik | Asisten tanya jawab informasi kategori dan event publik berbasis Gemini AI dengan *fallback* database |

## Pengujian Otomatis (`node:test`)

Seluruh rangkaian pengujian dibangun menggunakan `node:test` dan `node:assert/strict` bawaan Node.js 22 tanpa dependensi *test runner* eksternal:

| Perintah | Cakupan Pengujian | Membutuhkan Database |
| :--- | :--- | :--- |
| `npm test` | Seluruh *unit test* dan *contract test* (40 pengujian: keamanan, validator, *serverless*, layanan Gemini, *smoke*, OpenAPI, Postman, *preflight*) | Tidak |
| `npm run test:unit` | Uji unit `middlewares/security`, `utils/validator`, `utils/appError`, `services/geminiService`, dan konfigurasi Vercel | Tidak |
| `npm run test:contract` | Audit paritas dua arah 38 operasi Express terhadap OpenAPI 3.0.3, Postman Collection, dan *preflight* | Tidak |
| `npm run test:integration` | Uji E2E lintas modul termasuk perebutan kuota paralel dan revokasi token (13 pengujian) | Ya |
| `npm run test:all` | Eksekusi menyeluruh seluruh 53 pengujian lintas *suite* secara berurutan | Ya |
| `npm run check:preflight` | Audit sintaksis seluruh berkas `.js`, bebas UTF-8 BOM, `.gitignore`, kebersihan rahasia, dan paritas `README.md` | Tidak |
| `npm run smoke` | Menjalankan *live smoke test* 8 titik baca-saja terhadap server lokal atau URL produksi (`SMOKE_BASE_URL`) | Ya (lokal) / Remote |

## Pengujian Manual dengan Postman

1. Impor berkas `postman/EventFlow.postman_collection.json` ke aplikasi Postman.
2. Impor salah satu berkas lingkungan sesuai target pengujian: `postman/EventFlow.local.postman_environment.json` untuk server lokal atau `postman/EventFlow.production.postman_environment.json` untuk server Vercel, lalu aktifkan *environment* tersebut di pojok kanan atas Postman.
3. Sesuaikan `organizer_email` dan `organizer_password` jika berbeda dari nilai contoh, lalu jalankan permintaan **Login Organizer** dan **Login Participant** pada folder `02 - Auth`. Skrip otomatis akan mengisi `organizer_access_token` dan `participant_access_token` secara terpisah sehingga seluruh folder lain langsung siap dijalankan tanpa perlu *login* ulang.
4. Saat membuat event melalui **Create Event (Organizer)**, *pre-request script* otomatis membentuk jadwal masa depan yang valid agar koleksi tetap dapat digunakan kapan saja.

## Integrasi Berkelanjutan (GitHub Actions CI)

Repositori ini dilengkapi alur kerja otomatis pada `.github/workflows/ci.yml` yang berjalan pada setiap *push* dan *pull request* ke cabang `main` (serta dapat dipicu manual lewat `workflow_dispatch`):

1. **Tahap 1 (`preflight-and-unit`):** Memasang dependensi deterministik via `npm ci` pada Node.js 22, lalu menjalankan `npm run check:preflight` dan `npm test`.
2. **Tahap 2 (`integration-e2e`):** Menyalakan kontainer `postgres:16-alpine` bersih dengan *healthcheck*, menjalankan `npm run test:integration`, memverifikasi idempotensi `npm run seed` dan `npm run seed:demo` masing-masing dua kali berturut-turut, lalu mengeksekusi `npm run smoke`.

## Panduan Deployment (Supabase + Vercel)

1. **Siapkan Database PostgreSQL di Supabase:** Buat proyek baru di Supabase, buka menu *Connect*, lalu salin *Connection String* jenis **Transaction Pooler** (port `6543`) agar hemat koneksi di lingkungan *serverless*.
2. **Hubungkan Repositori GitHub ke Vercel:** Impor repositori ini di dasbor Vercel. Berkas `vercel.json` secara otomatis mengarahkan seluruh jalur ke titik masuk `api/index.js`, sementara `package.json` mengunci runtime pada `Node.js 22.x`.
3. **Atur Environment Variables di Vercel:** Masukkan `NODE_ENV=production`, `POSTGRES_URL` (URL Transaction Pooler Supabase), `DB_POOL_MAX=2`, `DB_SYNC_ON_START=true`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS=4500`, `CORS_ORIGIN` (isi domain *frontend* produksi Anda atau `*` untuk uji publik), serta kredensial `SEED_ORGANIZER_*`.
4. **Deploy dan Verifikasi Otomatis:** Setelah *deployment* berhasil, jalankan `node scripts/smokeTest.js https://0174-event-flow-pws.vercel.app` (atau `SMOKE_BASE_URL=https://0174-event-flow-pws.vercel.app npm run smoke`) untuk memicu inisialisasi awal 5 tabel sekaligus memverifikasi 8 titik kesehatan, *security headers*, isolasi `draft`, dan Swagger UI HTTPS secara otomatis.
5. **Jalankan Seeder Fondasi ke Database Produksi:** Dari terminal lokal dengan `NODE_ENV=production` dan `POSTGRES_URL` mengarah ke Supabase, jalankan `npm run seed` satu kali untuk membentuk akun `organizer` dan 6 kategori baku.
6. **Optimasi Pasca-Inisialisasi:** Setelah seluruh tabel terbentuk stabil di Supabase, Anda dapat mengubah `DB_SYNC_ON_START=false` pada pengaturan Vercel agar *cold start* berikutnya melewati kueri sinkronisasi skema.

### Catatan Batasan Arsitektur Serverless

*Rate limiter* bawaan pada `middlewares/security.js` menyimpan hitungan permintaan di memori proses dengan pembersihan otomatis berbatas 10.000 entri. Pada Vercel *Serverless Functions*, penyimpanan memori berlaku per instansi kontainer aktif (*warm instance*), sehingga efektif meredam lonjakan permintaan cepat pada instansi yang sama namun belum tersinkronisasi global lintas instansi. Untuk skala trafik tinggi di masa depan, lapisan penyimpanan hitungan dapat ditingkatkan ke Redis terkelola seperti Upstash Redis tanpa mengubah kontrak *endpoint*.

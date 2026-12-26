const bcrypt = require("bcrypt");
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/testContext");

describe("Integration E2E: Category, Event, Anti-Overbooking, Check-in, Announcement, dan Dashboard", () => {
  const ts = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const org1Email = `e2e.ev.org1.${ts}@eventflow.id`;
  const org2Email = `e2e.ev.org2.${ts}@eventflow.id`;
  const p1Email = `e2e.ev.p1.${ts}@eventflow.id`;
  const p2Email = `e2e.ev.p2.${ts}@eventflow.id`;
  const p3Email = `e2e.ev.p3.${ts}@eventflow.id`;

  const createdEventIds = [];
  const createdCategoryIds = [];

  let ctx;
  let org1;
  let org2;
  let org1Token;
  let org2Token;
  let p1Token;
  let p2Token;
  let p3Token;

  let mainCategoryId;
  let mainEventId;
  let draftEventId;
  let winnerToken;
  let loserToken;
  let winnerReg;
  let loserReg;
  let reactivatedReg;
  let pinnedAnnId;
  let normalAnnId;

  before(async () => {
    ctx = await startTestServer();
    const health = await ctx.requestJson("/api/health");
    assert.equal(health.status, 200);

    const hash = await bcrypt.hash("Organizer123!", 10);
    org1 = await ctx.db.User.create({
      full_name: "Panitia E2E Satu",
      email: org1Email,
      password_hash: hash,
      role: "organizer",
      is_active: true,
    });
    org2 = await ctx.db.User.create({
      full_name: "Panitia E2E Dua",
      email: org2Email,
      password_hash: hash,
      role: "organizer",
      is_active: true,
    });

    const [org1Login, org2Login] = await Promise.all([
      ctx.requestJson("/api/auth/login", {
        method: "POST",
        body: { email: org1Email, password: "Organizer123!" },
      }),
      ctx.requestJson("/api/auth/login", {
        method: "POST",
        body: { email: org2Email, password: "Organizer123!" },
      }),
    ]);
    org1Token = org1Login.body.data.access_token;
    org2Token = org2Login.body.data.access_token;

    for (const [name, email] of [
      ["Peserta E2E 1", p1Email],
      ["Peserta E2E 2", p2Email],
      ["Peserta E2E 3", p3Email],
    ]) {
      const reg = await ctx.requestJson("/api/auth/register", {
        method: "POST",
        body: { full_name: name, email, password: "Password123!" },
      });
      assert.equal(reg.status, 201);
    }

    const [p1Login, p2Login, p3Login] = await Promise.all([
      ctx.requestJson("/api/auth/login", {
        method: "POST",
        body: { email: p1Email, password: "Password123!" },
      }),
      ctx.requestJson("/api/auth/login", {
        method: "POST",
        body: { email: p2Email, password: "Password123!" },
      }),
      ctx.requestJson("/api/auth/login", {
        method: "POST",
        body: { email: p3Email, password: "Password123!" },
      }),
    ]);

    p1Token = p1Login.body.data.access_token;
    p2Token = p2Login.body.data.access_token;
    p3Token = p3Login.body.data.access_token;
  });

  after(async () => {
    if (ctx) {
      if (createdEventIds.length > 0) {
        await ctx.db.Announcement.destroy({
          where: { event_id: createdEventIds },
        });
        await ctx.db.Registration.destroy({
          where: { event_id: createdEventIds },
        });
        await ctx.db.Event.destroy({ where: { id: createdEventIds } });
      }
      if (createdCategoryIds.length > 0) {
        await ctx.db.Category.destroy({ where: { id: createdCategoryIds } });
      }
      await ctx.db.User.destroy({
        where: { email: [org1Email, org2Email, p1Email, p2Email, p3Email] },
      });
      await ctx.close();
    }
  });

  it("CRUD Kategori menegakkan RBAC organizer dan mempertahankan slug saat update parsial", async () => {
    const partCreate = await ctx.requestJson("/api/categories", {
      method: "POST",
      token: p1Token,
      body: { name: `Kategori Ilegal ${ts}` },
    });
    assert.equal(partCreate.status, 403);

    const created = await ctx.requestJson("/api/categories", {
      method: "POST",
      token: org1Token,
      body: {
        name: `Kategori E2E ${ts}`,
        description: "Kategori khusus pengujian integrasi EventFlow.",
      },
    });
    assert.equal(created.status, 201);
    mainCategoryId = created.body.data.id;
    createdCategoryIds.push(mainCategoryId);
    const originalSlug = created.body.data.slug;

    const updated = await ctx.requestJson(`/api/categories/${mainCategoryId}`, {
      method: "PUT",
      token: org1Token,
      body: { name: `Kategori E2E Revisi ${ts}` },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.slug, originalSlug);

    const fetched = await ctx.requestJson(`/api/categories/${mainCategoryId}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.id, mainCategoryId);
  });

  it("Siklus Event menegakkan isolasi draft, proteksi BOLA, state machine, dan ON DELETE RESTRICT kategori", async () => {
    const now = Date.now();
    const basePayload = {
      category_id: mainCategoryId,
      organizer_id: org2.id,
      title: `Event Utama E2E ${ts}`,
      description: "Pengujian menyeluruh alur event, tiket, pengumuman, dan dasbor.",
      location: "Auditorium Kampus Terpadu",
      event_type: "hybrid",
      start_time: new Date(now + 172800000).toISOString(),
      end_time: new Date(now + 180000000).toISOString(),
      registration_deadline: new Date(now + 86400000).toISOString(),
      quota: 1,
      status: "draft",
    };

    const evMainRes = await ctx.requestJson("/api/events", {
      method: "POST",
      token: org1Token,
      body: basePayload,
    });
    assert.equal(evMainRes.status, 201);
    assert.equal(evMainRes.body.data.organizer_id, org1.id);
    mainEventId = evMainRes.body.data.id;
    createdEventIds.push(mainEventId);

    const evDraftRes = await ctx.requestJson("/api/events", {
      method: "POST",
      token: org1Token,
      body: {
        ...basePayload,
        title: `Event Draft E2E ${ts}`,
        quota: 50,
        status: "draft",
      },
    });
    assert.equal(evDraftRes.status, 201);
    draftEventId = evDraftRes.body.data.id;
    createdEventIds.push(draftEventId);

    const delUsedCategory = await ctx.requestJson(
      `/api/categories/${mainCategoryId}`,
      {
        method: "DELETE",
        token: org1Token,
      }
    );
    assert.equal(delUsedCategory.status, 409);

    const guestPeekDraft = await ctx.requestJson(`/api/events/${mainEventId}`);
    assert.equal(guestPeekDraft.status, 404);

    const org2PeekDraft = await ctx.requestJson(`/api/events/${mainEventId}`, {
      token: org2Token,
    });
    assert.equal(org2PeekDraft.status, 404);

    const org2Edit = await ctx.requestJson(`/api/events/${mainEventId}`, {
      method: "PUT",
      token: org2Token,
      body: { location: "Lokasi Ilegal" },
    });
    assert.equal(org2Edit.status, 403);

    const illegalStatusJump = await ctx.requestJson(
      `/api/events/${mainEventId}/status`,
      {
        method: "PATCH",
        token: org1Token,
        body: { status: "completed" },
      }
    );
    assert.equal(illegalStatusJump.status, 409);

    const openRes = await ctx.requestJson(`/api/events/${mainEventId}/status`, {
      method: "PATCH",
      token: org1Token,
      body: { status: "open" },
    });
    assert.equal(openRes.status, 200);
    assert.equal(openRes.body.data.status, "open");
  });

  it("Pendaftaran paralel anti-overbooking meloloskan tepat 1 peserta saat kuota 1, mendukung batal dan reaktivasi", async () => {
    const [race1, race2] = await Promise.all([
      ctx.requestJson("/api/registrations", {
        method: "POST",
        token: p1Token,
        body: { event_id: mainEventId, notes: "Pendaftar paralel 1" },
      }),
      ctx.requestJson("/api/registrations", {
        method: "POST",
        token: p2Token,
        body: { event_id: mainEventId, notes: "Pendaftar paralel 2" },
      }),
    ]);

    const sortedStatuses = [race1.status, race2.status].sort((a, b) => a - b);
    assert.deepEqual(sortedStatuses, [201, 409]);

    const winnerIsP1 = race1.status === 201;
    winnerToken = winnerIsP1 ? p1Token : p2Token;
    loserToken = winnerIsP1 ? p2Token : p1Token;
    winnerReg = winnerIsP1 ? race1.body.data : race2.body.data;

    const dupReg = await ctx.requestJson("/api/registrations", {
      method: "POST",
      token: winnerToken,
      body: { event_id: mainEventId },
    });
    assert.equal(dupReg.status, 409);

    const cancelByOther = await ctx.requestJson(
      `/api/registrations/${winnerReg.id}/cancel`,
      {
        method: "PATCH",
        token: loserToken,
      }
    );
    assert.equal(cancelByOther.status, 403);

    const cancelOk = await ctx.requestJson(
      `/api/registrations/${winnerReg.id}/cancel`,
      {
        method: "PATCH",
        token: winnerToken,
      }
    );
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.body.data.status, "cancelled");

    const loserTakeSeat = await ctx.requestJson("/api/registrations", {
      method: "POST",
      token: loserToken,
      body: { event_id: mainEventId, notes: "Mengambil kursi kosong" },
    });
    assert.equal(loserTakeSeat.status, 201);
    loserReg = loserTakeSeat.body.data;

    const raiseQuota = await ctx.requestJson(`/api/events/${mainEventId}`, {
      method: "PUT",
      token: org1Token,
      body: { quota: 4 },
    });
    assert.equal(raiseQuota.status, 200);
    assert.equal(raiseQuota.body.data.quota, 4);

    const reReg = await ctx.requestJson("/api/registrations", {
      method: "POST",
      token: winnerToken,
      body: { event_id: mainEventId, notes: "Daftar ulang setelah kuota naik" },
    });
    assert.equal(reReg.status, 201);
    assert.equal(reReg.body.data.id, winnerReg.id);
    assert.notEqual(reReg.body.data.ticket_code, winnerReg.ticket_code);
    reactivatedReg = reReg.body.data;

    const p3Reg = await ctx.requestJson("/api/registrations", {
      method: "POST",
      token: p3Token,
      body: { event_id: mainEventId },
    });
    assert.equal(p3Reg.status, 201);

    const p3Cancel = await ctx.requestJson(
      `/api/registrations/${p3Reg.body.data.id}/cancel`,
      {
        method: "PATCH",
        token: p3Token,
      }
    );
    assert.equal(p3Cancel.status, 200);

    const lowerQuotaTooMuch = await ctx.requestJson(
      `/api/events/${mainEventId}`,
      {
        method: "PUT",
        token: org1Token,
        body: { quota: 1 },
      }
    );
    assert.equal(lowerQuotaTooMuch.status, 409);

    const deleteWithHistory = await ctx.requestJson(
      `/api/events/${mainEventId}`,
      {
        method: "DELETE",
        token: org1Token,
      }
    );
    assert.equal(deleteWithHistory.status, 409);
  });

  it("Riwayat tiket, detail dua peran, daftar pendaftar, dan check-in ID/kode tiket berjalan konsisten", async () => {
    const myTickets = await ctx.requestJson(
      `/api/registrations/my?search=${ts}&status=registered`,
      { token: loserToken }
    );
    assert.equal(myTickets.status, 200);
    assert.equal(myTickets.body.data.length, 1);

    const detailOtherPart = await ctx.requestJson(
      `/api/registrations/${loserReg.id}`,
      { token: winnerToken }
    );
    assert.equal(detailOtherPart.status, 403);

    const detailOwnerOrg = await ctx.requestJson(
      `/api/registrations/${loserReg.id}`,
      { token: org1Token }
    );
    assert.equal(detailOwnerOrg.status, 200);

    const detailOtherOrg = await ctx.requestJson(
      `/api/registrations/${loserReg.id}`,
      { token: org2Token }
    );
    assert.equal(detailOtherOrg.status, 403);

    const ciOtherOrg = await ctx.requestJson(
      `/api/registrations/${loserReg.id}/check-in`,
      {
        method: "PATCH",
        token: org2Token,
      }
    );
    assert.equal(ciOtherOrg.status, 403);

    const ciById = await ctx.requestJson(
      `/api/registrations/${loserReg.id}/check-in`,
      {
        method: "PATCH",
        token: org1Token,
      }
    );
    assert.equal(ciById.status, 200);
    assert.equal(ciById.body.data.status, "attended");
    assert.ok(ciById.body.data.checked_in_at);

    const ciDuplicate = await ctx.requestJson(
      `/api/registrations/${loserReg.id}/check-in`,
      {
        method: "PATCH",
        token: org1Token,
      }
    );
    assert.equal(ciDuplicate.status, 409);

    const ciByCode = await ctx.requestJson("/api/registrations/check-in", {
      method: "POST",
      token: org1Token,
      body: { ticket_code: reactivatedReg.ticket_code.toLowerCase() },
    });
    assert.equal(ciByCode.status, 200);
    assert.equal(ciByCode.body.data.status, "attended");

    const eventRegs = await ctx.requestJson(
      `/api/events/${mainEventId}/registrations`,
      { token: org1Token }
    );
    assert.equal(eventRegs.status, 200);
    assert.deepEqual(eventRegs.body.meta.summary, {
      quota: 4,
      registered: 0,
      attended: 2,
      cancelled: 1,
      active_count: 2,
      remaining_quota: 2,
    });
  });

  it("Nested routes pengumuman menegakkan prioritas pinned, isolasi draft, dan scoping lintas event", async () => {
    const a1 = await ctx.requestJson(`/api/events/${mainEventId}/announcements`, {
      method: "POST",
      token: org1Token,
      body: {
        title: "Pengumuman Reguler",
        content: "Lokasi parkir tersedia di sisi selatan gedung.",
        is_pinned: false,
      },
    });
    assert.equal(a1.status, 201);
    normalAnnId = a1.body.data.id;

    const a2 = await ctx.requestJson(`/api/events/${mainEventId}/announcements`, {
      method: "POST",
      token: org1Token,
      body: {
        title: "Pengumuman Tersemat Penting",
        content: "Wajib membawa KTM dan kode tiket EventFlow.",
        is_pinned: true,
      },
    });
    assert.equal(a2.status, 201);
    pinnedAnnId = a2.body.data.id;

    const listPublic = await ctx.requestJson(
      `/api/events/${mainEventId}/announcements`
    );
    assert.equal(listPublic.status, 200);
    assert.equal(listPublic.body.data.length, 2);
    assert.equal(listPublic.body.data[0].id, pinnedAnnId);

    const guestDraftAnns = await ctx.requestJson(
      `/api/events/${draftEventId}/announcements`
    );
    assert.equal(guestDraftAnns.status, 404);

    const crossEventGet = await ctx.requestJson(
      `/api/events/${draftEventId}/announcements/${normalAnnId}`,
      { token: org1Token }
    );
    assert.equal(crossEventGet.status, 404);

    const org2DeleteAnn = await ctx.requestJson(
      `/api/events/${mainEventId}/announcements/${normalAnnId}`,
      {
        method: "DELETE",
        token: org2Token,
      }
    );
    assert.equal(org2DeleteAnn.status, 403);
  });

  it("Dasbor organizer dan analitik event menghitung metrik, pengecualian kuota draft, serta tren harian UTC secara akurat", async () => {
    const emptyOrg2Overview = await ctx.requestJson("/api/dashboard/overview", {
      token: org2Token,
    });
    assert.equal(emptyOrg2Overview.status, 200);
    assert.equal(emptyOrg2Overview.body.data.events.total, 0);
    assert.equal(emptyOrg2Overview.body.data.registrations.fill_rate_percent, 0);

    await ctx.db.Registration.update(
      { registered_at: new Date(Date.now() - 86400000) },
      { where: { id: reactivatedReg.id } }
    );

    const org1Overview = await ctx.requestJson(
      "/api/dashboard/overview?limit=5",
      { token: org1Token }
    );
    assert.equal(org1Overview.status, 200);
    const ov = org1Overview.body.data;
    assert.equal(ov.events.total, 2);
    assert.equal(ov.events.total_quota_all, 54);
    assert.equal(ov.events.published_quota, 4);
    assert.equal(ov.registrations.active_count, 2);
    assert.equal(ov.registrations.fill_rate_percent, 50);
    assert.equal(ov.registrations.attendance_rate_percent, 100);
    assert.equal(ov.registrations.cancellation_rate_percent, 33.33);
    assert.equal(ov.announcements.total, 2);
    assert.equal(ov.announcements.pinned, 1);

    const analyticsOtherOrg = await ctx.requestJson(
      `/api/dashboard/events/${mainEventId}/analytics`,
      { token: org2Token }
    );
    assert.equal(analyticsOtherOrg.status, 403);

    const analyticsOwner = await ctx.requestJson(
      `/api/dashboard/events/${mainEventId}/analytics`,
      { token: org1Token }
    );
    assert.equal(analyticsOwner.status, 200);
    const an = analyticsOwner.body.data;
    assert.equal(an.metrics.fill_rate_percent, 50);
    assert.equal(an.metrics.attendance_rate_percent, 100);
    assert.equal(an.metrics.cancellation_rate_percent, 33.33);
    assert.equal(an.registration_trend.length, 2);
    assert.equal(
      an.registration_trend.reduce((sum, item) => sum + item.count, 0),
      2
    );
    assert.equal(an.recent_check_ins.length, 2);
  });

  it("Penghapusan pengumuman, event bersih, dan kategori tak terpakai berjalan tuntas", async () => {
    const delAnn = await ctx.requestJson(
      `/api/events/${mainEventId}/announcements/${normalAnnId}`,
      {
        method: "DELETE",
        token: org1Token,
      }
    );
    assert.equal(delAnn.status, 200);

    const delDraftEv = await ctx.requestJson(`/api/events/${draftEventId}`, {
      method: "DELETE",
      token: org1Token,
    });
    assert.equal(delDraftEv.status, 200);

    const tempCat = await ctx.requestJson("/api/categories", {
      method: "POST",
      token: org1Token,
      body: { name: `Kategori Bersih ${ts}` },
    });
    assert.equal(tempCat.status, 201);
    createdCategoryIds.push(tempCat.body.data.id);

    const delTempCat = await ctx.requestJson(
      `/api/categories/${tempCat.body.data.id}`,
      {
        method: "DELETE",
        token: org1Token,
      }
    );
    assert.equal(delTempCat.status, 200);
  });
});

const bcrypt = require("bcrypt");
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/testContext");

describe("Integration E2E: Health, Auth, Refresh Rotation, Profil, dan Kontrol Akun", () => {
  const ts = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const org1Email = `e2e.auth.org1.${ts}@eventflow.id`;
  const org2Email = `e2e.auth.org2.${ts}@eventflow.id`;
  const p1Email = `e2e.auth.p1.${ts}@eventflow.id`;
  const p2Email = `e2e.auth.p2.${ts}@eventflow.id`;
  const uniqueNim = `E2ENIM-${ts.slice(-8)}`;

  let ctx;
  let org1;
  let org2;
  let org1Token;
  let p1Id;
  let p1Token;
  let p1RefreshToken;
  let p2Token;

  before(async () => {
    ctx = await startTestServer();
    const healthRes = await ctx.requestJson("/api/health");
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.data.status, "ok");

    const hash = await bcrypt.hash("Organizer123!", 10);
    org1 = await ctx.db.User.create({
      full_name: "Organizer Uji Satu",
      email: org1Email,
      password_hash: hash,
      role: "organizer",
      is_active: true,
    });
    org2 = await ctx.db.User.create({
      full_name: "Organizer Uji Dua",
      email: org2Email,
      password_hash: hash,
      role: "organizer",
      is_active: true,
    });

    const orgLogin = await ctx.requestJson("/api/auth/login", {
      method: "POST",
      body: { email: org1Email, password: "Organizer123!" },
    });
    assert.equal(orgLogin.status, 200);
    org1Token = orgLogin.body.data.access_token;
  });

  after(async () => {
    if (ctx) {
      await ctx.db.User.destroy({
        where: { email: [org1Email, org2Email, p1Email, p2Email] },
      });
      await ctx.close();
    }
  });

  it("POST /api/auth/register mengunci peran participant dan menolak email duplikat", async () => {
    const reg1 = await ctx.requestJson("/api/auth/register", {
      method: "POST",
      body: {
        full_name: "Peserta Integrasi Satu",
        email: p1Email,
        password: "Password123!",
        role: "organizer",
      },
    });
    assert.equal(reg1.status, 201);
    const createdUser = reg1.body.data.user || reg1.body.data;
    assert.equal(createdUser.email, p1Email);
    assert.equal(createdUser.role, "participant");

    const dupReg = await ctx.requestJson("/api/auth/register", {
      method: "POST",
      body: {
        full_name: "Duplikat Email",
        email: p1Email.toUpperCase(),
        password: "Password123!",
      },
    });
    assert.equal(dupReg.status, 409);

    const reg2 = await ctx.requestJson("/api/auth/register", {
      method: "POST",
      body: {
        full_name: "Peserta Integrasi Dua",
        email: p2Email,
        password: "Password123!",
      },
    });
    assert.equal(reg2.status, 201);
  });

  it("POST /api/auth/login, GET /api/auth/me, dan rotasi POST /api/auth/refresh menolak token lama", async () => {
    const login1 = await ctx.requestJson("/api/auth/login", {
      method: "POST",
      body: { email: p1Email, password: "Password123!" },
    });
    assert.equal(login1.status, 200);
    assert.ok((login1.headers.get("cache-control") || "").includes("no-store"));

    p1Id = login1.body.data.user.id;
    p1Token = login1.body.data.access_token;
    const oldRefresh = login1.body.data.refresh_token;

    const meRes = await ctx.requestJson("/api/auth/me", { token: p1Token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, p1Email);

    const refreshed = await ctx.requestJson("/api/auth/refresh", {
      method: "POST",
      body: { refresh_token: oldRefresh },
    });
    assert.equal(refreshed.status, 200);
    assert.notEqual(refreshed.body.data.refresh_token, oldRefresh);
    p1Token = refreshed.body.data.access_token;
    p1RefreshToken = refreshed.body.data.refresh_token;

    const replayOldRefresh = await ctx.requestJson("/api/auth/refresh", {
      method: "POST",
      body: { refresh_token: oldRefresh },
    });
    assert.equal(replayOldRefresh.status, 401);

    const login2 = await ctx.requestJson("/api/auth/login", {
      method: "POST",
      body: { email: p2Email, password: "Password123!" },
    });
    assert.equal(login2.status, 200);
    p2Token = login2.body.data.access_token;
  });

  it("GET/PUT /api/users/profile menjaga kunci peran dan validasi keunikan NIM", async () => {
    const profileRes = await ctx.requestJson("/api/users/profile", {
      token: p1Token,
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.activity_summary.total_registrations, 0);

    const updateRes = await ctx.requestJson("/api/users/profile", {
      method: "PUT",
      token: p1Token,
      body: {
        full_name: "Peserta Satu Revisi",
        nim_or_id: uniqueNim,
        phone_number: "+6281299001122",
        role: "organizer",
        is_active: false,
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.full_name, "Peserta Satu Revisi");
    assert.equal(updateRes.body.data.nim_or_id, uniqueNim);
    assert.equal(updateRes.body.data.role, "participant");
    assert.equal(updateRes.body.data.is_active, true);

    const dupNimRes = await ctx.requestJson("/api/users/profile", {
      method: "PUT",
      token: p2Token,
      body: { nim_or_id: uniqueNim },
    });
    assert.equal(dupNimRes.status, 409);
  });

  it("PATCH /api/users/password mengembalikan 400 bila sandi lama salah dan mencabut sesi refresh saat berhasil", async () => {
    const wrongPass = await ctx.requestJson("/api/users/password", {
      method: "PATCH",
      token: p1Token,
      body: {
        current_password: "SandiSalah123!",
        new_password: "PasswordBaru123!",
      },
    });
    assert.equal(wrongPass.status, 400);

    const okPass = await ctx.requestJson("/api/users/password", {
      method: "PATCH",
      token: p1Token,
      body: {
        current_password: "Password123!",
        new_password: "PasswordBaru123!",
        confirm_password: "PasswordBaru123!",
      },
    });
    assert.equal(okPass.status, 200);

    const revokedRefresh = await ctx.requestJson("/api/auth/refresh", {
      method: "POST",
      body: { refresh_token: p1RefreshToken },
    });
    assert.equal(revokedRefresh.status, 401);

    const relogin = await ctx.requestJson("/api/auth/login", {
      method: "POST",
      body: { email: p1Email, password: "PasswordBaru123!" },
    });
    assert.equal(relogin.status, 200);
    p1Token = relogin.body.data.access_token;
    p1RefreshToken = relogin.body.data.refresh_token;
  });

  it("GET /api/users dan PATCH /api/users/:id/status menegakkan RBAC, anti-lockout, serta revokasi sesi", async () => {
    const partList = await ctx.requestJson("/api/users", { token: p1Token });
    assert.equal(partList.status, 403);

    const orgList = await ctx.requestJson(`/api/users?search=${ts}`, {
      token: org1Token,
    });
    assert.equal(orgList.status, 200);
    assert.equal(orgList.body.meta.current_page, 1);
    assert.equal(orgList.body.data.length, 4);

    const selfDeactivate = await ctx.requestJson(
      `/api/users/${org1.id}/status`,
      {
        method: "PATCH",
        token: org1Token,
        body: { is_active: false },
      }
    );
    assert.equal(selfDeactivate.status, 409);

    const peerOrgDeactivate = await ctx.requestJson(
      `/api/users/${org2.id}/status`,
      {
        method: "PATCH",
        token: org1Token,
        body: { is_active: false },
      }
    );
    assert.equal(peerOrgDeactivate.status, 403);

    const deactivateP1 = await ctx.requestJson(`/api/users/${p1Id}/status`, {
      method: "PATCH",
      token: org1Token,
      body: { is_active: false },
    });
    assert.equal(deactivateP1.status, 200);
    assert.equal(deactivateP1.body.data.is_active, false);

    const blockedMe = await ctx.requestJson("/api/auth/me", { token: p1Token });
    assert.equal(blockedMe.status, 403);

    const reactivateP1 = await ctx.requestJson(`/api/users/${p1Id}/status`, {
      method: "PATCH",
      token: org1Token,
      body: { is_active: true },
    });
    assert.equal(reactivateP1.status, 200);

    const wipedRefresh = await ctx.requestJson("/api/auth/refresh", {
      method: "POST",
      body: { refresh_token: p1RefreshToken },
    });
    assert.equal(wipedRefresh.status, 401);
  });

  it("POST /api/auth/logout mencabut refresh token aktif secara permanen", async () => {
    const freshLogin = await ctx.requestJson("/api/auth/login", {
      method: "POST",
      body: { email: p1Email, password: "PasswordBaru123!" },
    });
    assert.equal(freshLogin.status, 200);

    const logoutRes = await ctx.requestJson("/api/auth/logout", {
      method: "POST",
      token: freshLogin.body.data.access_token,
    });
    assert.equal(logoutRes.status, 200);

    const refreshAfterLogout = await ctx.requestJson("/api/auth/refresh", {
      method: "POST",
      body: { refresh_token: freshLogin.body.data.refresh_token },
    });
    assert.equal(refreshAfterLogout.status, 401);
  });
});

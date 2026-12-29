import {
  clearLoginAttempts,
  createSession,
  ensureAuthTables,
  isValidEmail,
  json,
  normalizeEmail,
  originAllowed,
  publicUser,
  readJson,
  recordLoginAttempt,
  tooManyLoginAttempts,
  verifyPassword,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: "Database not configured yet." }, 503);
  if (!originAllowed(request)) return json({ ok: false, error: "Invalid request." }, 403);

  const data = await readJson(request);
  if (!data) return json({ ok: false, error: "Invalid request." }, 400);

  const email = normalizeEmail(data.email);
  const password = typeof data.password === "string" ? data.password : "";
  if (!isValidEmail(email) || !password) {
    return json({ ok: false, error: "Enter your email and password." }, 400);
  }

  await ensureAuthTables(env.DB);

  if (await tooManyLoginAttempts(env.DB, email)) {
    return json(
      { ok: false, error: "Too many sign-in attempts. Please wait 15 minutes and try again." },
      429
    );
  }

  const row = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
  const valid = row ? await verifyPassword(password, row.password_salt, row.password_hash) : false;

  if (!valid) {
    await recordLoginAttempt(request, env.DB, email);
    return json({ ok: false, error: "Email or password is incorrect." }, 401);
  }

  await clearLoginAttempts(env.DB, email);
  const cookie = await createSession(env.DB, row.id);
  return json({ ok: true, user: publicUser(row), message: "Signed in." }, 200, {
    "set-cookie": cookie,
  });
}

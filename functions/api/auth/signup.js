import {
  PUBLIC_ROLES,
  clean,
  createSession,
  ensureAuthTables,
  hashPassword,
  isValidEmail,
  json,
  normalizeEmail,
  originAllowed,
  publicUser,
  readJson,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: "Database not configured yet." }, 503);
  if (!originAllowed(request)) return json({ ok: false, error: "Invalid request." }, 403);

  const data = await readJson(request);
  if (!data) return json({ ok: false, error: "Invalid request." }, 400);

  const name = clean(data.name, 120);
  const email = normalizeEmail(data.email);
  const password = typeof data.password === "string" ? data.password : "";
  const role = clean(data.role, 20);
  const caregiverType = role === "caregiver" ? clean(data.caregiverType, 20) : "";
  const organization = role === "institute" ? clean(data.organization, 160) : "";
  const area = clean(data.area, 120);

  if (!PUBLIC_ROLES.has(role)) {
    return json(
      { ok: false, error: "Choose family, caregiver, or institute. Coordinator accounts are invite-only." },
      400
    );
  }
  if (!name) return json({ ok: false, error: "Your name is required." }, 400);
  if (!isValidEmail(email)) return json({ ok: false, error: "Enter a valid email address." }, 400);
  if (password.length < 10) {
    return json({ ok: false, error: "Password must be at least 10 characters." }, 400);
  }
  if (role === "caregiver" && !["nurse", "attendant"].includes(caregiverType)) {
    return json({ ok: false, error: "Choose registered nurse or trained attendant." }, 400);
  }
  if (role === "institute" && !organization) {
    return json({ ok: false, error: "Institute or organization name is required." }, 400);
  }

  await ensureAuthTables(env.DB);

  const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first();
  if (existing) {
    return json(
      { ok: false, error: "An account with this email already exists. Try signing in." },
      409
    );
  }

  const { hash, salt } = await hashPassword(password);
  const result = await env.DB.prepare(
    `INSERT INTO users (name, email, password_hash, password_salt, role, caregiver_type, organization, area)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(name, email, hash, salt, role, caregiverType || null, organization || null, area || null)
    .run();

  const userId = result.meta.last_row_id;
  const cookie = await createSession(env.DB, userId);
  const row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();

  return json(
    { ok: true, user: publicUser(row), message: "Welcome to Sahara Care." },
    201,
    { "set-cookie": cookie }
  );
}

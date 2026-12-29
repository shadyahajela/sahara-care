// Sahara Care v1 backend: interest registrations only.
// No health data, no care passports, no emergency requests are stored here.
const ALLOWED_TYPES = new Set(["family", "caregiver", "institute"]);

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: "Database not configured yet." }, 503);

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid request." }, 400);
  }

  const type = clean(data.type, 20);
  const name = clean(data.name, 120);
  const contact = clean(data.contact, 160);
  const area = clean(data.area, 120);
  const message = clean(data.message, 1000);
  const consent = data.consent === true;

  if (!ALLOWED_TYPES.has(type)) return json({ ok: false, error: "Choose family, caregiver, or institute." }, 400);
  if (!name || !contact) return json({ ok: false, error: "Name and phone or email are required." }, 400);
  if (!consent) return json({ ok: false, error: "Consent is required." }, 400);

  await env.DB.prepare(
    "INSERT INTO interest_registrations (type, name, contact, area, message, consent, created_at) VALUES (?, ?, ?, ?, ?, 1, datetime('now'))"
  ).bind(type, name, contact, area, message).run();

  return json({ ok: true, message: "Thank you. We have saved your interest." }, 201);
}

export async function onRequestGet() {
  return json({ ok: true, service: "sahara-care-interest", version: 1 });
}

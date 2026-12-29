// Sahara Care auth: email + password accounts for every user type.
// Roles: family, caregiver, institute (public sign-up) and coordinator
// (invite-only; accounts are created manually in the database, never via
// public sign-up). Senior Mode deliberately has no login.
//
// Passwords are hashed with PBKDF2-SHA256 and a per-user salt; only the
// hash is stored. Sessions are random tokens in an HttpOnly cookie; only
// the SHA-256 hash of the token is stored in D1.

export const PUBLIC_ROLES = new Set(["family", "caregiver", "institute"]);
export const ALL_ROLES = new Set(["family", "caregiver", "institute", "coordinator"]);

const SESSION_COOKIE = "sahara_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000;

export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extraHeaders },
  });
}

export function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function normalizeEmail(value) {
  return clean(value, 160).toLowerCase();
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Reject cross-site POSTs (CSRF defence alongside SameSite=Lax cookies).
export function originAllowed(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function readJson(request) {
  try {
    const data = await request.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password, saltBase64) {
  const salt = saltBase64 ? fromBase64(saltBase64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return { hash: toBase64(new Uint8Array(bits)), salt: toBase64(salt) };
}

export async function verifyPassword(password, saltBase64, expectedHashBase64) {
  const { hash } = await hashPassword(password, saltBase64);
  const a = fromBase64(hash);
  const b = fromBase64(expectedHashBase64);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

export async function ensureAuthTables(db) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('family', 'caregiver', 'institute', 'coordinator')),
        caregiver_type TEXT CHECK (caregiver_type IN ('nurse', 'attendant')),
        organization TEXT,
        area TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS login_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_login_attempts_email_time ON login_attempts (email, attempted_at)"
    ),
  ]);
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    caregiverType: row.caregiver_type || null,
    organization: row.organization || null,
    area: row.area || null,
  };
}

export async function createSession(db, userId) {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(tokenHash, userId, expires.toISOString())
    .run();
  const cookie =
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; ` +
    `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`;
  return cookie;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function sessionTokenFromRequest(request) {
  const cookie = request.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return "";
}

export async function getSessionUser(request, db) {
  const token = sessionTokenFromRequest(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
    )
    .bind(tokenHash)
    .first();
  return row || null;
}

export async function deleteSession(request, db) {
  const token = sessionTokenFromRequest(request);
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
}

// Basic brute-force brake: max 10 failed logins per email in 15 minutes.
export async function tooManyLoginAttempts(db, email) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM login_attempts
       WHERE email = ? AND attempted_at > datetime('now', '-15 minutes')`
    )
    .bind(email)
    .first();
  return row && row.n >= 10;
}

export async function recordLoginAttempt(request, db, email) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const ipHash = await sha256Hex(ip);
  await db
    .prepare("INSERT INTO login_attempts (email, ip_hash) VALUES (?, ?)")
    .bind(email, ipHash)
    .run();
}

export async function clearLoginAttempts(db, email) {
  await db.prepare("DELETE FROM login_attempts WHERE email = ?").bind(email).run();
}

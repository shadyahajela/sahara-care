import {
  clearSessionCookie,
  deleteSession,
  ensureAuthTables,
  json,
  originAllowed,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!originAllowed(request)) return json({ ok: false, error: "Invalid request." }, 403);
  if (env.DB) {
    await ensureAuthTables(env.DB);
    await deleteSession(request, env.DB);
  }
  return json({ ok: true, message: "Signed out." }, 200, {
    "set-cookie": clearSessionCookie(),
  });
}

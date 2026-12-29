import { ensureAuthTables, getSessionUser, json, publicUser } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: false, error: "Database not configured yet." }, 503);
  await ensureAuthTables(env.DB);
  const row = await getSessionUser(request, env.DB);
  return json({ ok: true, user: publicUser(row) });
}

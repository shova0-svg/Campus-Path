#!/usr/bin/env node
/**
 * Removes the avatar files the Account Center proof uploaded, through the
 * Storage API. Direct SQL deletes from `storage.objects` are blocked by the
 * `storage.protect_delete()` guard, so the API is the only supported path.
 *
 * Usage: node scripts/account-center-storage-cleanup.mjs
 */

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const PASSWORD = process.env.ACCOUNT_PROOF_PASSWORD ?? "Expiry!23456789";

if (!URL_BASE || !KEY) {
  console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  process.exit(2);
}

const ACCOUNTS = [
  { email: "zz-test-account-owner@example.test", id: "cccccccc-0000-4000-8000-000000000001" },
  { email: "zz-test-account-other@example.test", id: "cccccccc-0000-4000-8000-000000000002" },
];

async function signIn(email) {
  const response = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`sign-in failed for ${email}: HTTP ${response.status}`);
  const body = await response.json();
  return body.access_token;
}

async function listFolder(token, prefix) {
  const response = await fetch(`${URL_BASE}/storage/v1/object/list/avatars`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix }),
  });
  if (!response.ok) return [];
  const body = await response.json();
  return Array.isArray(body) ? body : [];
}

async function removePaths(token, paths) {
  if (!paths.length) return 0;
  const response = await fetch(`${URL_BASE}/storage/v1/object/avatars`, {
    method: "DELETE",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!response.ok) throw new Error(`remove failed: HTTP ${response.status}`);
  return paths.length;
}

async function main() {
  let removed = 0;
  for (const account of ACCOUNTS) {
    const token = await signIn(account.email);
    const objects = await listFolder(token, `${account.id}/`);
    const paths = objects
      .map((o) => (typeof o === "string" ? o : o.name))
      .filter((name) => typeof name === "string");
    const count = await removePaths(token, paths);
    removed += count;
    console.log(`${account.email}: removed ${count} file(s)`);
  }
  console.log(`\ntotal removed: ${removed}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

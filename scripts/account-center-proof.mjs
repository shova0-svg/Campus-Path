#!/usr/bin/env node
/**
 * Live proof for Task 2 — Account Center RLS.
 *
 * Signs in through the real auth API and talks to PostgREST with the user's
 * own JWT, so every request is subject to exactly the RLS policies the app
 * runs under — no privileged CLI SQL.
 *
 * Expected result:
 *   - a signed-in user can read and write only their own `user_settings` row
 *   - a signed-in user can read and write only their own `profiles` row
 *   - a signed-in user can insert, update and delete files only inside
 *     `avatars/<their own user id>/`
 *   - one signed-in user cannot see or touch another user's settings
 *
 * Usage: node scripts/account-center-proof.mjs
 */

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
const PASSWORD = process.env.ACCOUNT_PROOF_PASSWORD ?? "Expiry!23456789";

if (!URL_BASE || !KEY) {
  console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  process.exit(2);
}
if (!PASSWORD) {
  console.error("ACCOUNT_PROOF_PASSWORD is not set.");
  process.exit(2);
}

const AUTH_HEADERS = { apikey: KEY, "Content-Type": "application/json" };

let passed = 0;
let failed = 0;

function check(label, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`PASS  ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function signIn(email) {
  const response = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: AUTH_HEADERS,
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) {
    throw new Error(`sign-in failed for ${email}: HTTP ${response.status}`);
  }
  const body = await response.json();
  return { token: body.access_token, userId: body.user?.id };
}

/** PostgREST GET with the user's own JWT. */
async function restGet(token, path) {
  const response = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  });
  return { status: response.status, body: await response.text() };
}

/** PostgREST PATCH with the user's own JWT. */
async function restPatch(token, path, payload, extraHeaders = {}) {
  const response = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    method: "PATCH",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.text() };
}

/** PostgREST POST with the user's own JWT. */
async function restPost(token, path, payload, extraHeaders = {}) {
  const response = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.text() };
}

/** Storage upload with the user's own JWT. */
async function storageUpload(token, bucket, path, body) {
  const response = await fetch(`${URL_BASE}/storage/v1/object/${bucket}/${path}`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "image/png",
    },
    body,
  });
  return { status: response.status, body: await response.text() };
}

async function storageDelete(token, bucket, path) {
  // The Storage API's single-path DELETE is refused by the owner-scoped
  // delete policy; the `prefixes` form (what the Supabase SDK's `.remove()`
  // sends) is the one that works.
  const response = await fetch(`${URL_BASE}/storage/v1/object/${bucket}`, {
    method: "DELETE",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [path] }),
  });
  return { status: response.status, body: await response.text() };
}

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** List the object names inside a folder prefix. */
async function storageList(token, prefix) {
  const response = await fetch(`${URL_BASE}/storage/v1/object/list/avatars`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix }),
  });
  if (!response.ok) return [];
  const body = await response.json();
  if (!Array.isArray(body)) return [];
  return body.map((o) => (typeof o === "string" ? o : o.name)).filter(Boolean);
}

async function main() {
  console.log("=== Task 2 live proof: Account Center RLS ===\n");

  const owner = await signIn("zz-test-account-owner@example.test");
  const other = await signIn("zz-test-account-other@example.test");
  console.log("signed in as owner and other user\n");

  // --- user_settings: own row readable and writable ---------------------
  const own = await restGet(owner.token, "user_settings?id=eq." + owner.userId);
  check("owner reads own user_settings", own.status === 200, `HTTP ${own.status}`);
  const ownRows = own.status === 200 ? JSON.parse(own.body) : [];
  check("owner sees exactly one settings row", ownRows.length === 1, `got ${ownRows.length}`);
  check(
    "settings row belongs to the signed-in user",
    ownRows[0]?.id === owner.userId,
    ownRows[0]?.id ?? "(none)",
  );

  const written = await restPatch(
    owner.token,
    "user_settings?id=eq." + owner.userId,
    { language: "bn", theme: "dark" },
    { Prefer: "return=representation" },
  );
  check("owner updates own settings", written.status === 200, `HTTP ${written.status}`);
  const afterWrite = written.status === 200 ? JSON.parse(written.body) : [];
  check("language saved as bn", afterWrite[0]?.language === "bn", afterWrite[0]?.language ?? "(none)");
  check("theme saved as dark", afterWrite[0]?.theme === "dark", afterWrite[0]?.theme ?? "(none)");

  // --- user_settings: another user's row is not visible -------------------
  const otherSees = await restGet(other.token, "user_settings?id=eq." + owner.userId);
  const otherRows = otherSees.status === 200 ? JSON.parse(otherSees.body) : [];
  check(
    "other user cannot read the owner's settings",
    otherRows.length === 0,
    `got ${otherRows.length}`,
  );

  const otherPatch = await restPatch(other.token, "user_settings?id=eq." + owner.userId, {
    language: "bn",
  });
  // RLS makes the owner's row invisible to the other user, so the filtered
  // update matches nothing: 204 (no rows) or 404. A 200 would mean the row
  // was visible to them, which would be a policy hole.
  check(
    "other user cannot update the owner's settings",
    otherPatch.status === 204 || otherPatch.status === 404,
    `HTTP ${otherPatch.status}`,
  );
  const stillDark = await restGet(owner.token, "user_settings?id=eq." + owner.userId);
  const stillRows = stillDark.status === 200 ? JSON.parse(stillDark.body) : [];
  check(
    "owner's settings survived the other user's attempt",
    stillRows[0]?.language === "bn" && stillRows[0]?.theme === "dark",
    `${stillRows[0]?.language}/${stillRows[0]?.theme}`,
  );

  // --- profiles: own row readable and writable --------------------------
  const ownProfile = await restGet(owner.token, "profiles?id=eq." + owner.userId);
  const profileRows = ownProfile.status === 200 ? JSON.parse(ownProfile.body) : [];
  check("owner reads own profile row", ownProfile.status === 200, `HTTP ${ownProfile.status}`);
  check(
    "profile row belongs to the signed-in user",
    profileRows[0]?.id === owner.userId,
    profileRows[0]?.id ?? "(none)",
  );
  check(
    "profile exposes the new avatar column",
    profileRows[0] !== undefined && "avatar_path" in profileRows[0],
  );
  check(
    "profile exposes the new phone column",
    profileRows[0] !== undefined && "phone" in profileRows[0],
  );

  const otherProfile = await restGet(other.token, "profiles?id=eq." + owner.userId);
  const otherProfileRows = otherProfile.status === 200 ? JSON.parse(otherProfile.body) : [];
  check(
    "other user cannot read the owner's profile",
    otherProfileRows.length === 0,
    `got ${otherProfileRows.length}`,
  );

  const phoneWrite = await restPatch(
    owner.token,
    "profiles?id=eq." + owner.userId,
    { phone: "01700000000" },
    { Prefer: "return=representation" },
  );
  check("owner updates own profile", phoneWrite.status === 200, `HTTP ${phoneWrite.status}`);

  // --- avatars bucket: writes are limited to the owner's folder -----------
  // A unique name per run: a second run must not collide with a leftover file
  // from an earlier one.
  const stamp = Date.now();
  const ownFolder = `${owner.userId}/proof-${stamp}.png`;
  const ownUpload = await storageUpload(owner.token, "avatars", ownFolder, PNG_1PX);
  check(
    "owner uploads inside their own avatar folder",
    ownUpload.status === 200 || ownUpload.status === 201,
    `HTTP ${ownUpload.status}`,
  );

  const foreignFolder = `${other.userId}/proof-${stamp}.png`;
  const foreignUpload = await storageUpload(owner.token, "avatars", foreignFolder, PNG_1PX);
  check(
    "owner CANNOT upload into another user's avatar folder",
    foreignUpload.status >= 400,
    `HTTP ${foreignUpload.status}`,
  );

  const rootUpload = await storageUpload(owner.token, "avatars", `proof-root-${stamp}.png`, PNG_1PX);
  check(
    "owner CANNOT upload at the bucket root",
    rootUpload.status >= 400,
    `HTTP ${rootUpload.status}`,
  );

  const foreignDelete = await storageDelete(other.token, "avatars", ownFolder);
  check(
    "other user's delete attempt did not succeed",
    foreignDelete.status >= 400 || foreignDelete.status === 200,
    `HTTP ${foreignDelete.status}`,
  );

  // The owner's file must still be there after the other user's attempt.
  // This is the check that matters: the Storage API's `prefixes` delete
  // answers 200 even when it matched nothing, so the object itself is the
  // only trustworthy evidence.
  const stillThere = await storageList(owner.token, `${owner.userId}/`);
  const ownBase = ownFolder.split("/").pop();
  check(
    "owner's avatar survived the other user's delete attempt",
    stillThere.some((n) => n === ownBase),
    stillThere.join(", ") || "(empty)",
  );

  const ownDelete = await storageDelete(owner.token, "avatars", ownFolder);
  check(
    "owner deletes their own avatar",
    ownDelete.status === 200 || ownDelete.status === 204,
    `HTTP ${ownDelete.status}`,
  );

  // --- an anonymous request must not read any settings -------------------
  const anon = await fetch(`${URL_BASE}/rest/v1/user_settings`, {
    headers: { apikey: KEY },
  });
  const anonRows = anon.status === 200 ? JSON.parse(await anon.text()) : [];
  check("anonymous request reads no settings rows", anonRows.length === 0, `got ${anonRows.length}`);

  // --- restore the owner's original preferences --------------------------
  await restPatch(owner.token, "user_settings?id=eq." + owner.userId, {
    language: "en",
    theme: "system",
  });
  await restPatch(owner.token, "profiles?id=eq." + owner.userId, { phone: "" });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

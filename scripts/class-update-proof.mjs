#!/usr/bin/env node
/**
 * Live proof for Task 1 — expired class updates.
 *
 * Signs in the three throw-away test accounts through the real auth API and
 * reads `class_updates` through PostgREST, so the RLS read policy applies
 * exactly as it does in the app.
 *
 * Expected result:
 *   - the student of the test class sees only today's and tomorrow's updates
 *   - the CR of the test class sees all three (the expired one is their
 *     "Past updates" entry)
 *   - a student of another class sees none
 *
 * Requires scripts/class-update-seed.sql to have been applied first.
 *
 * Usage: node scripts/class-update-proof.mjs
 */

const URL_BASE = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!URL_BASE || !KEY) {
  console.error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  process.exit(2);
}

const PASSWORD = process.env.EXPIRY_PROOF_PASSWORD ?? "";

if (!PASSWORD) {
  console.error("EXPIRY_PROOF_PASSWORD is not set.");
  process.exit(2);
}
const CLASS_DEPARTMENT = "Expiry Test Department";
const OTHER_DEPARTMENT = "Other Test Department";
/** The dedicated test institute created by class-update-seed.sql. */
const TEST_INSTITUTE = "zz-test-expiry";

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
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) {
    throw new Error(`sign-in failed for ${email}: HTTP ${response.status}`);
  }
  const body = await response.json();
  return body.access_token;
}

/** Reads the updates visible to this user, exactly like the app does. */
async function readUpdates(token, department) {
  const query = new URLSearchParams({
    select: "title,event_date,expires_at",
    institute_id: `eq.${TEST_INSTITUTE}`,
    department: `eq.${department}`,
    semester: "eq.6",
    shift: "eq.1",
    order: "event_date.asc",
  });
  const response = await fetch(`${URL_BASE}/rest/v1/class_updates?${query}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`read failed: HTTP ${response.status}`);
  }
  return response.json();
}

const titles = (rows) => rows.map((r) => r.title).sort();

async function main() {
  console.log("=== Task 1 live proof: expired class updates ===\n");

  const studentToken = await signIn("zz-test-expiry-student@example.test");
  const crToken = await signIn("zz-test-expiry-cr@example.test");
  const otherToken = await signIn("zz-test-expiry-other@example.test");
  console.log("signed in as student, CR and other-class student\n");

  // --- the student of the test class ------------------------------------
  const studentRows = await readUpdates(studentToken, CLASS_DEPARTMENT);
  const studentTitles = titles(studentRows);
  console.log("student sees:", studentTitles.join(", ") || "(none)");
  check(
    "student does NOT see yesterday's expired update",
    !studentTitles.includes("Expiry yesterday"),
  );
  check("student sees today's update", studentTitles.includes("Expiry today"));
  check("student sees tomorrow's update", studentTitles.includes("Expiry tomorrow"));
  check("student sees exactly 2 updates", studentRows.length === 2, `got ${studentRows.length}`);

  // --- the CR of the test class -----------------------------------------
  const crRows = await readUpdates(crToken, CLASS_DEPARTMENT);
  const crTitles = titles(crRows);
  console.log("CR sees:", crTitles.join(", ") || "(none)");
  check("CR sees the expired update (Past section)", crTitles.includes("Expiry yesterday"));
  check("CR sees today's update", crTitles.includes("Expiry today"));
  check("CR sees tomorrow's update", crTitles.includes("Expiry tomorrow"));
  check("CR sees all 3 updates", crRows.length === 3, `got ${crRows.length}`);

  // --- a student of another class ---------------------------------------
  const otherRows = await readUpdates(otherToken, CLASS_DEPARTMENT);
  console.log("other-class student sees:", titles(otherRows).join(", ") || "(none)");
  check("student of another class sees no updates", otherRows.length === 0, `got ${otherRows.length}`);

  // --- the expiry instants on the rows ----------------------------------
  console.log("");
  for (const row of crRows) {
    console.log(`  ${row.title}: event_date=${row.event_date} expires_at=${row.expires_at}`);
  }
  const yesterday = crRows.find((r) => r.title === "Expiry yesterday");
  if (yesterday) {
    const expiry = new Date(yesterday.expires_at);
    const endOfEventDate = new Date(`${yesterday.event_date}T18:00:00.000Z`); // 23:59:59 Dhaka
    const sameDay =
      expiry.toISOString().slice(0, 10) === yesterday.event_date;
    check(
      "expired update expires on its own event_date in Dhaka",
      sameDay,
      `event_date=${yesterday.event_date} expires_at=${yesterday.expires_at}`,
    );
    check(
      "expiry is at the end of the event date (23:59:59 Dhaka)",
      Math.abs(expiry.getTime() - endOfEventDate.getTime()) < 1000,
    );
  }

  console.log(`\n=== ${passed} passed, ${failed} failed ===`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("proof failed:", error.message);
  process.exit(1);
});

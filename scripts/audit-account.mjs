/**
 * Provisions the throw-away audit account the UI audit and the browser
 * journeys sign in with.
 *
 * The account is disposable: it is created on demand, carries a CR
 * assignment for one class (so the CR and Updates screens have data), and
 * can be deleted at any time. Nothing here touches a real user — the email
 * always ends in `.test`, and the class key is fixed.
 *
 * The password comes from `AUDIT_PASSWORD` so it never lands in the repo.
 *
 * The account is created with SQL through the Supabase CLI, because the
 * signup endpoint rejects `.test` addresses and there is no service-role key
 * in the environment. Two details of that raw insert matter: `auth.users`
 * has no database default for `created_at` / `updated_at` (GoTrue fills them
 * in Go code), and `confirmed_at` is a generated column that must not be
 * written. Getting either wrong makes the password grant fail with a 500
 * "Database error querying schema".
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const AUDIT_EMAIL = "zz-test-account-owner@example.test";
export const AUDIT_CLASS = {
  instituteId: "rpi",
  department: "cst",
  semester: 4,
  shift: 1,
};

/**
 * Run a SQL statement against the live project as a privileged role.
 *
 * The CLI takes a file, not stdin, so the statement goes to a temporary file.
 */
function sql(statement) {
  const dir = mkdtempSync(join(tmpdir(), "cp-audit-"));
  const file = join(dir, "query.sql");
  try {
    writeFileSync(file, statement);
    return execFileSync("supabase", ["db", "query", "--remote", "--yes", "--file", file], {
      cwd: ROOT,
      encoding: "utf8",
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Make sure the audit account exists, is confirmed, has a student profile
 * for the audit class, and is the CR of that class.
 *
 * Returns the account id.
 */
export function ensureAuditAccount(password) {
  if (!password) {
    throw new Error("AUDIT_PASSWORD is required to provision the audit account");
  }

  const rows = sql(
    `select id from auth.users where email = '${AUDIT_EMAIL}';`,
  );
  const match = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.exec(rows);
  const id = match ? match[0] : null;

  if (!id) {
    // created_at / updated_at have no database default on auth.users; GoTrue
    // fills them in Go code. A raw insert that leaves them NULL makes the
    // password grant fail with a 500 "Database error querying schema", because
    // GoTrue scans the row into non-nullable timestamps.
    sql(`
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, confirmation_token,
        recovery_token, email_change_token_new, email_change_token_current,
        email_change, phone_change, created_at, updated_at
      ) values (
        '00000000-0000-0000-0000-000000000000',
        gen_random_uuid(), 'authenticated', 'authenticated',
        '${AUDIT_EMAIL}',
        crypt('${password.replace(/'/g, "''")}', gen_salt('bf')),
        now(),
        '{"provider":"email","providers":["email"],"email_verified":true}',
        '{"display_name":"audit_owner"}',
        '', '', '', '', '', '',
        now(), now()
      );
    `);
  } else {
    // Repair an account that was provisioned by an older revision of this
    // script and therefore has NULL timestamps. `confirmed_at` is a generated
    // column derived from email_confirmed_at, so it is never written here.
    sql(`
      update auth.users
      set created_at = now(), updated_at = now(),
          email_confirmed_at = coalesce(email_confirmed_at, now())
      where email = '${AUDIT_EMAIL}'
        and (created_at is null or updated_at is null
             or email_confirmed_at is null);
    `);
  }

  sql(`
    insert into auth.identities (
      provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    )
    select id, id,
           jsonb_build_object('sub', id, 'email', email, 'email_verified', true),
           'email', now(), now(), now()
    from auth.users where email = '${AUDIT_EMAIL}'
    on conflict do nothing;

    insert into public.student_profiles (user_id, institute_id, department, semester, shift)
    select id, '${AUDIT_CLASS.instituteId}', '${AUDIT_CLASS.department}',
           ${AUDIT_CLASS.semester}, '${AUDIT_CLASS.shift}'
    from auth.users where email = '${AUDIT_EMAIL}'
    on conflict do nothing;

    insert into public.class_representatives (email, institute_id, department, semester, shift)
    select email, '${AUDIT_CLASS.instituteId}', '${AUDIT_CLASS.department}',
           ${AUDIT_CLASS.semester}, ${AUDIT_CLASS.shift}
    from auth.users where email = '${AUDIT_EMAIL}'
    on conflict do nothing;
  `);

  const after = sql(`select id from auth.users where email = '${AUDIT_EMAIL}';`);
  const found = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.exec(after);
  if (!found) throw new Error("could not provision the audit account");
  return found[0];
}

/** Remove the audit account and everything it owns. */
export function removeAuditAccount() {
  sql(`
    delete from public.class_updates where created_by in (
      select id from auth.users where email = '${AUDIT_EMAIL}'
    );
    delete from public.class_representatives where email = '${AUDIT_EMAIL}';
    delete from public.student_profiles where user_id in (
      select id from auth.users where email = '${AUDIT_EMAIL}'
    );
    delete from public.user_settings where id in (
      select id from auth.users where email = '${AUDIT_EMAIL}'
    );
    delete from public.profiles where id in (
      select id from auth.users where email = '${AUDIT_EMAIL}'
    );
    delete from auth.identities where user_id in (
      select id from auth.users where email = '${AUDIT_EMAIL}'
    );
    delete from auth.users where email = '${AUDIT_EMAIL}';
  `);
}

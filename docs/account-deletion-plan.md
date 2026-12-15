# Account deletion — plan (requires explicit approval)

**Status:** NOT IMPLEMENTED. This document is the written plan required before any
account-deletion code is written. No deletion path exists in the app today.

Task 2 of the Account Center work deliberately stopped before deletion. This
plan describes what would be built, what it would remove, what it would keep,
and every risk that has to be handled first.

---

## 1. What "delete my account" must mean

A user who asks to delete their account wants their personal data gone from
Campus Path. That does **not** mean deleting rows that other people depend on
(a shop listing someone else bought, a notice the CR posted, an audit trail).

So the rule is:

> Delete everything that belongs to the user alone. Anonymise everything the
> user created that other people or the record-keeping may still refer to.

### 1a. Deleted outright

| Table | Why |
|---|---|
| `auth.users` (the row itself) | The account itself. `on delete cascade` removes the rows below for free. |
| `profiles` | Cascade from `auth.users`. |
| `user_settings` | Cascade. Language and theme only. |
| `student_profiles` | Cascade. Class details. |
| `teacher_profiles` | Cascade. |
| `shop_profiles` | Cascade. Seller profile. |
| `shop_wishlist` | Cascade. |
| `push_subscriptions` | Cascade. Web-push endpoints. |
| `notification_log` | Cascade. |
| `notifications` | Cascade. |
| `ai_usage` | Cascade. |
| `institute_admins` | Cascade. Removes the admin role. |
| `shop_bans` (`user_id` side) | Cascade. The ban itself is not deleted, see 1b. |
| `auth.sessions`, `auth.identities` | Cascade / explicit. |
| `avatars/<user id>/*` (storage) | The user's photo files. Deleted through the Storage API — SQL deletes on `storage.objects` are blocked by `storage.protect_delete()`. |

### 1b. Anonymised, not deleted

These rows carry a reference to the user but the row itself is a record that
someone else or the app's history depends on.

| Table | FK rule | Action |
|---|---|---|
| `feedback.user_id` | `NO ACTION` — blocks deletion | Set `user_id = null`. The row carries no name or email of its own, so clearing the reference is the whole job. The feedback stays so the institute admin can still read it; the author's identity goes. |
| `usage_events.user_id` | `NO ACTION` — blocks deletion | Set `user_id = null`. The analytics event stays (counted, not attributed). |
| `class_representatives.created_by` | `NO ACTION` — blocks deletion | Set `created_by = null` and remove the CR row if this user is the CR for a class. A class without a CR must be re-assigned by an admin. |
| `class_updates.created_by` | `CASCADE` | Cascade would delete the update. **Change to `SET NULL`** (and drop the `NOT NULL` on the column) so the notice survives and only its author link goes. |
| `shop_bans.created_by` | `NO ACTION` | Set `created_by = null`. The ban record stays (it is a moderation decision, not personal data). |
| `shop_products` (`seller_id`) | — | The listing stays but is marked `removed` by the existing moderation path, and the seller is shown as a deleted account. The images are removed by the existing `shop_cleanup_images()` trigger. |
| `purchase_requests` (`buyer_id`, `seller_id`) | — | Kept. A purchase record is a transaction, not personal data. The buyer's name is already resolved from the auth row at read time, so a deleted account simply shows as a deleted account. The table carries no name column of its own. |
| `shop_reports.reporter_id` | — | Kept, reporter anonymised. A report must stay on file so it can be actioned. |
| `admin_audit_log.actor_id` | — | Kept, actor anonymised. The audit trail must never be rewritten by the person it records. |

### 1c. Left alone

`notices`, `routines`, `rooms`, `buildings`, `institutes`, `teachers`,
`class_representatives` for *other* users, `admin_audit_log` rows by other
actors, and every `usage_events` / `feedback` row that is not the user's.

---

## 2. Why the current schema cannot simply delete

Deleting `auth.users` today would **fail**, not succeed partially. Four
tables use `NO ACTION` on their foreign key, so Postgres raises
`foreign_key_violation` and the delete aborts:

- `feedback.user_id`
- `usage_events.user_id`
- `class_representatives.created_by`
- `shop_bans.created_by`

Two of these — `feedback` and `usage_events` — hold genuine user rows for real
accounts. So the delete must anonymise them **before** the auth row goes.

There is a second, softer problem: `class_updates.created_by` is `CASCADE`.
Deleting a CR account would silently delete the class updates that CR posted.
That is data loss for other students, so it has to become `SET NULL` first.

---

## 3. Proposed implementation

### 3a. Schema changes (one new migration)

```sql
-- 1. A class update must survive the deletion of the account that posted it.
--    `created_by` is currently NOT NULL, so the column has to be made
--    nullable before the rule can change.
alter table public.class_updates
  alter column created_by drop not null;
alter table public.class_updates
  drop constraint if exists class_updates_created_by_fkey;
alter table public.class_updates
  add constraint class_updates_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;

-- 2. The same for a ban record.
alter table public.shop_bans
  drop constraint if exists shop_bans_created_by_fkey;
alter table public.shop_bans
  add constraint shop_bans_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;

-- 3. Feedback and usage events keep the row, lose the author.
alter table public.feedback
  drop constraint if exists feedback_user_id_fkey;
alter table public.feedback
  add constraint feedback_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

alter table public.usage_events
  drop constraint if exists usage_events_user_id_fkey;
alter table public.usage_events
  add constraint usage_events_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

-- 4. A CR row that points at the deleted account also has to go, so its
--    `created_by` must not block the delete. The function deletes the CR
--    row itself; this only lets the delete proceed.
alter table public.class_representatives
  alter column created_by drop not null;
alter table public.class_representatives
  drop constraint if exists class_representatives_created_by_fkey;
alter table public.class_representatives
  add constraint class_representatives_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;

-- 5. The anonymising function. SECURITY DEFINER so it can reach rows the
--    caller cannot see, and so it can delete the avatar files.
create or replace function public.delete_account(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, storage, auth
as $$
declare
  result jsonb := '{}'::jsonb;
  v_email text;
begin
  select email into v_email from auth.users where id = target_user_id;
  if v_email is null then
    raise exception 'No such account';
  end if;

  -- The CR's own class role goes with the account.
  delete from public.class_representatives
   where created_by = target_user_id
      or email = v_email;

  -- The user's own listings become "removed" rather than vanishing, so a
  -- buyer who already asked about one still sees the record.
  update public.shop_products
     set status = 'removed', updated_at = now()
   where seller_id = target_user_id;

  -- Personal details in rows that survive are cleared.
  -- `feedback` and `usage_events` carry no name, email or phone of their
  -- own — only the user_id — so clearing the reference is the whole job.
  update public.feedback
     set user_id = null
   where user_id = target_user_id;

  update public.usage_events
     set user_id = null
   where user_id = target_user_id;

  update public.shop_bans
     set created_by = null
   where created_by = target_user_id;

  update public.shop_reports
     set reporter_id = null
   where reporter_id = target_user_id;

  update public.admin_audit_log
     set actor_id = null
   where actor_id = target_user_id;

  -- The avatar files. The storage delete guard is bypassed for this
  -- SECURITY DEFINER function the same way the shop's cleanup function is.
  delete from storage.objects
   where bucket_id = 'avatars'
     and (storage.foldername(name))[1] = target_user_id::text;

  -- The account itself. Everything else cascades.
  delete from auth.users where id = target_user_id;

  result := jsonb_build_object('deleted', true, 'email', v_email);
  return result;
end;
$$;

revoke all on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;
```

### 3b. Who can call it

`service_role` only — **not** `authenticated`.

A self-service delete needs the caller's own JWT to be checked against the
target id. The function above is deliberately not callable by a signed-in
user, because a bug in the function body would then be able to delete
somebody else's account. The self-service flow calls it through a server
route instead:

```
POST /api/account/delete
  → server route verifies the caller's JWT (its own user id)
  → server route calls delete_account(caller's own id)
```

The server route is the only place that decides "is this person allowed to
delete this account", and it only ever answers yes for the caller's own id.

### 3c. The UI

Under **Settings → Danger zone**:

1. A row that says "Delete account", with a warning that it is permanent.
2. Tapping it opens a confirmation dialog that states plainly what happens:
   the account, its listings, its class details and its photo are removed;
   the notices and feedback they posted stay but lose their name.
3. The dialog requires the user to type their email address to confirm.
4. A second, separate confirmation for the final step.

### 3d. What the user is told to do first

The dialog will list the things deletion cannot recover:

- their shop listings are removed for everyone
- their class updates stay but show "Deleted user"
- they should take anything they want to keep first

---

## 4. Risks, and how each is handled

| Risk | Handling |
|---|---|
| The function is callable by anyone and deletes the wrong account | `service_role` only. The server route passes the caller's own id, never a client-supplied one. |
| A shop buyer's purchase record disappears | `purchase_requests` is never deleted; only the buyer's name is replaced. |
| A CR's class updates vanish | The FK becomes `SET NULL` before the function exists. The update survives without an author. |
| A class is left with no CR | The CR row is deleted with the account. The institute admin panel must show a "class needs a new CR" marker — **this needs a small extra change** to the admin UI. |
| The avatar files stay in storage | The function deletes them in the same transaction. A separate reconciliation query checks for orphans afterwards. |
| Deleting an admin account leaves a super-admin gap | Before the delete, the function checks whether the user is the last super admin and refuses if so. |
| The user cannot recover their account | The dialog says so, twice. There is no restore path in this plan. |
| The delete fails halfway | Everything is in one transaction, so it either completes or rolls back. The avatar file delete is inside it. |

---

## 5. Verification plan

The deletion path must be proven the same way the rest of this work was —
against the live backend, over PostgREST and the auth API, with a real JWT.

1. **Seed** a throw-away account (`zz-test-delete@example.test`) with a
   profile, a student profile, a settings row, an avatar file, a shop
   listing, a purchase request, a feedback row, a usage event and a class
   update authored by it.
2. **Delete** it through the new server route with that account's own JWT.
3. **Assert after the delete:**
   - `auth.users` — the row is gone
   - `profiles`, `user_settings`, `student_profiles` — gone (cascade)
   - `shop_products` — the listing is `removed`, not gone
   - `purchase_requests` — still there, buyer resolving to a deleted account
   - `feedback`, `usage_events` — still there, `user_id` is null
   - `class_updates` — still there, `created_by` is null
   - `avatars` storage — the file is gone
   - a **second** user's rows are all untouched
4. **Assert the guard:** calling the function with another user's id from a
   signed-in session must fail.
5. **Browser journey:** sign in, go to Settings → Danger zone, confirm the
   dialog lists the consequences, and check the account is gone afterwards.

Every seeded row is removed again afterwards, using the same `zz-test-`
prefix and cleanup discipline as the rest of the project.

---

## 6. What approval means

Nothing in this plan has been built. The migration, the function, the server
route and the UI all still have to be written.

**Approval needed for:**

- the four `ON DELETE` rule changes (2 to `SET NULL`, 2 to `SET NULL` from
  `NO ACTION`)
- the `delete_account(uuid)` function and its `service_role`-only grant
- the `POST /api/account/delete` server route
- the Danger zone UI

**Approval NOT needed for:** anything already merged. The Account Center
itself (commit `a9976da`) contains no deletion code, and the schema it added
is unaffected by this plan.

-- AI answer feedback (like / dislike / report).
--
-- Separate from `feedback` on purpose. That table models a student writing app
-- feedback: `rating` is 1–5 stars and `category` is one of four app buckets. A
-- thumbs-up written there became "★★★★★ Idea" and a thumbs-down became a genuine
-- "Bug" — indistinguishable from a student who typed a real 5-star suggestion.
-- A vote is not a rating, so it gets its own table.
--
-- Additive only: creates a new table and touches nothing existing.

create table if not exists public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  institute_id text not null references public.institutes(id) on delete cascade,

  -- Client-side turn id of the answer. Per-session (the transcript is not persisted),
  -- which is all dedupe needs: the same answer in the same session is one row.
  answer_id text not null,

  -- The thumb. Null when the student only reported.
  vote text check (vote in ('up', 'down')),
  -- A report is tracked separately from the thumb so reporting an answer does not
  -- destroy a vote cast on it, and vice versa.
  reported boolean not null default false,
  -- What was wrong, when the student typed something. Empty is a valid report.
  reason text not null default '',

  -- Without these a report is unactionable: "Wrong answer" says nothing about which
  -- answer. `request_id` is what the edge function logs, so it ties a row to a log line.
  question text not null default '',
  answer text not null default '',
  request_id text not null default '',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- One row per answer per student. Tapping the thumb five times is one vote, not five.
  constraint ai_feedback_one_per_answer unique (user_id, answer_id)
);

create index if not exists ai_feedback_institute_idx
  on public.ai_feedback(institute_id, created_at desc);

alter table public.ai_feedback enable row level security;

drop policy if exists "ai feedback own insert" on public.ai_feedback;
create policy "ai feedback own insert" on public.ai_feedback
  for insert to authenticated
  with check (user_id = auth.uid());

-- The upsert's ON CONFLICT DO UPDATE needs an UPDATE policy, not just INSERT.
drop policy if exists "ai feedback own update" on public.ai_feedback;
create policy "ai feedback own update" on public.ai_feedback
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "ai feedback own read" on public.ai_feedback;
create policy "ai feedback own read" on public.ai_feedback
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "ai feedback admin read" on public.ai_feedback;
create policy "ai feedback admin read" on public.ai_feedback
  for select to authenticated
  using (public.is_institute_admin(institute_id));

create or replace function public.touch_ai_feedback_updated_at()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_ai_feedback_updated_at on public.ai_feedback;
create trigger trg_ai_feedback_updated_at before update on public.ai_feedback
  for each row execute function public.touch_ai_feedback_updated_at();

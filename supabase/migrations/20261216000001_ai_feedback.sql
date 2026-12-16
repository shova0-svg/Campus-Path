-- Campus AI — thumbs up / thumbs down feedback on an answer.
--
-- One row per (user, answer). The answer text and the question are denormalised
-- onto the row so an institute admin can read the feedback without joining
-- back to the AI request log.
--
-- Access:
--   - the author may read, insert and update their own row;
--   - an institute admin may read every row of their institute;
--   - a student may never see another student's feedback.

create table if not exists public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  institute_id text not null references public.institutes (id) on delete cascade,
  answer_id text not null,
  vote text check (vote in ('up', 'down')),
  reported boolean not null default false,
  reason text not null default '',
  question text not null default '',
  answer text not null default '',
  request_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_feedback_one_per_answer unique (user_id, answer_id)
);

create index if not exists ai_feedback_institute_idx
  on public.ai_feedback (institute_id, created_at desc);

alter table public.ai_feedback enable row level security;

drop policy if exists "ai feedback own insert" on public.ai_feedback;
create policy "ai feedback own insert" on public.ai_feedback
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "ai feedback own read" on public.ai_feedback;
create policy "ai feedback own read" on public.ai_feedback
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "ai feedback own update" on public.ai_feedback;
create policy "ai feedback own update" on public.ai_feedback
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "ai feedback admin read" on public.ai_feedback;
create policy "ai feedback admin read" on public.ai_feedback
  for select to authenticated
  using (public.is_institute_admin(institute_id));

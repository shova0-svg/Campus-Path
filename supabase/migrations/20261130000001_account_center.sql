-- Account Center — avatars bucket + per-user settings.
-- Owner-scoped: every row and every file belongs to exactly one auth.uid().
-- Language defaults to English; the in-app toggle switches the whole UI to Bangla.

-- 1. Avatars bucket ------------------------------------------------------
-- Public bucket: profile photos are shown on shop listings and notices.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars', 'avatars', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Each user may only write inside their own folder: avatars/<auth.uid()>/...
drop policy if exists "avatars insert" on storage.objects;
create policy "avatars insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars update" on storage.objects;
create policy "avatars update" on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars delete" on storage.objects;
create policy "avatars delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. user_settings -------------------------------------------------------
create table if not exists public.user_settings (
  id uuid primary key references auth.users(id) on delete cascade,
  language text not null default 'en',
  theme text not null default 'system',
  notification_sound boolean not null default true,
  push_reminders boolean not null default true,
  marketing_emails boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_settings_language_check check (language in ('bn', 'en')),
  constraint user_settings_theme_check check (theme in ('system', 'light', 'dark'))
);

alter table public.user_settings enable row level security;

drop policy if exists "user_settings own select" on public.user_settings;
create policy "user_settings own select" on public.user_settings for select to authenticated
  using (id = auth.uid());

drop policy if exists "user_settings own insert" on public.user_settings;
create policy "user_settings own insert" on public.user_settings for insert to authenticated
  with check (id = auth.uid());

drop policy if exists "user_settings own update" on public.user_settings;
create policy "user_settings own update" on public.user_settings for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "user_settings own delete" on public.user_settings;
create policy "user_settings own delete" on public.user_settings for delete to authenticated
  using (id = auth.uid());

-- 3. Profile avatar + phone ---------------------------------------------
-- profiles already exists (id, display_name); add the two account fields.
alter table public.profiles add column if not exists avatar_path text not null default '';
alter table public.profiles add column if not exists phone text not null default '';

-- 4. Default settings row per user --------------------------------------
create or replace function public.handle_new_user_settings()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  insert into public.user_settings (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_settings on auth.users;
create trigger on_auth_user_created_settings after insert on auth.users
  for each row execute function public.handle_new_user_settings();

insert into public.user_settings (id)
select id from auth.users
on conflict (id) do nothing;

-- 5. Keep updated_at fresh -----------------------------------------------
create or replace function public.touch_user_settings_updated_at()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at before update on public.user_settings
  for each row execute function public.touch_user_settings_updated_at();

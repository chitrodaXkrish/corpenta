create table if not exists public.go_live_settings (
  id boolean primary key default true check (id = true),
  youtube_url text not null,
  is_published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.go_live_settings enable row level security;

grant select, insert, update on public.go_live_settings to authenticated;

create policy "signed-in users can view go live link"
  on public.go_live_settings for select
  using ((auth.uid() is not null and is_published) or public.is_admin());

create policy "admins manage go live link"
  on public.go_live_settings for all
  using (public.is_admin())
  with check (public.is_admin());

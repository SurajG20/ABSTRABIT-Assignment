-- Bookmarks table + RLS + Realtime (run in Supabase SQL Editor or via supabase db push)

create extension if not exists "pgcrypto";

create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  url text not null,
  created_at timestamptz not null default now()
);

create index bookmarks_user_created_idx on public.bookmarks (user_id, created_at desc);

alter table public.bookmarks enable row level security;

create policy "bookmarks_select_own"
  on public.bookmarks
  for select
  using (auth.uid() = user_id);

create policy "bookmarks_insert_own"
  on public.bookmarks
  for insert
  with check (auth.uid() = user_id);

create policy "bookmarks_delete_own"
  on public.bookmarks
  for delete
  using (auth.uid() = user_id);

alter publication supabase_realtime add table public.bookmarks;

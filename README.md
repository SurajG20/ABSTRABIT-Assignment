# Smart Bookmark

Google OAuth bookmark manager built with Next.js + Supabase. Each user sees only their own bookmarks, and updates sync across tabs in realtime.

**Live app (Vercel):** `<add-your-url>`
**GitHub repo (public):** `<add-your-repo-url>`
**Loom walkthrough (<5 min):** `<add-your-loom-url>`

## Run locally

1. Run [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) in your Supabase project.
2. Copy [`.env.example`](.env.example) to `.env.local` and fill `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Run `npm install` and `npm run dev`.

## Supabase Auth + RLS

- Auth provider: Google OAuth (`/auth/callback` exchanges code for session).
- RLS policies on `bookmarks`:
  - `SELECT`: `auth.uid() = user_id`
  - `INSERT`: `with check (auth.uid() = user_id)`
  - `DELETE`: `using (auth.uid() = user_id)`
- Why correct: every query is scoped by JWT identity, so users cannot read/write other users' rows.

## Realtime Sync

- Uses `postgres_changes` subscription on `public.bookmarks` with `filter: user_id=eq.<uid>`.
- Handles `INSERT`, `UPDATE`, `DELETE` to update local list state instantly.
- Cleans up with `supabase.removeChannel(channel)` in effect teardown.
- Adds silent refetch on focus/visibility/subscribed to recover from background tab throttling.

## Bonus Feature

Auto title suggestion from URL (`/api/link-preview`) to speed up saving links while keeping manual control.

## Problems and fixes

- Background tabs can miss websocket events -> added silent resync on tab return/reconnect.
- OAuth redirects can break on hosted environments -> configured proper Supabase redirect URLs and callback flow.

## If I had more time

Add edit + tags/folders for better organization (requires schema updates, RLS extension, and UI flows).

# Smart Bookmark

Next.js (App Router) + Tailwind CSS + Supabase: Google OAuth only, private bookmarks enforced with Row Level Security, and cross-tab updates via Supabase Realtime. UI is a light, dashboard-style experience (stats, sticky header, card grid, favicons).

**Live app:** add your production URL after deploying to Vercel, e.g. `https://your-project.vercel.app`

**Loom walkthrough:** [add your Loom link here]

## Local development

1. Create a Supabase project and run the SQL in [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) once (SQL Editor or `supabase db push`). If `alter publication supabase_realtime add table` errors because the table is already in the publication, skip that line.
2. Copy [`.env.example`](.env.example) to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. `npm install` then `npm run dev` and open `http://localhost:3000`.

## Supabase: Google OAuth

1. In **Authentication → Providers**, enable **Google** and paste the Client ID and Client Secret from Google Cloud Console (APIs & Services → Credentials → OAuth 2.0 Client ID, type **Web application**).
2. In Google Cloud, add **Authorized redirect URIs** exactly as Supabase shows (Supabase dashboard → Authentication → Google → callback URL).
3. Under **Authentication → URL Configuration**, set **Site URL** to your primary origin (e.g. production Vercel URL).
4. Add **Redirect URLs** for every environment you use, for example:
   - `http://localhost:3000/**`
   - `https://<your-project>.vercel.app/**`
   - Preview deployments: either add each preview URL or use a stable preview domain if you use one.

This app sends users to `/auth/callback?next=/bookmarks` after Google so the session cookies are set server-side via `exchangeCodeForSession`.

## Row Level Security (RLS)

All policies are in [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql).

| Policy | Command | Rule |
|--------|---------|------|
| `bookmarks_select_own` | SELECT | `auth.uid() = user_id` |
| `bookmarks_insert_own` | INSERT | `with check (auth.uid() = user_id)` |
| `bookmarks_delete_own` | DELETE | `using (auth.uid() = user_id)` |

**Why this is correct:** PostgreSQL applies RLS to every query using the JWT from the request. `auth.uid()` is the signed-in user’s id. Another user’s JWT cannot satisfy `auth.uid() = user_id` for your rows, so reads and deletes are impossible across accounts even if someone bypasses the UI. The insert policy stops clients from forging `user_id` for someone else.

## Realtime sync

- The `bookmarks` table is added to the `supabase_realtime` publication in the migration so `postgres_changes` events are emitted.
- The client subscribes in [`src/components/bookmarks/BookmarksClient.tsx`](src/components/bookmarks/BookmarksClient.tsx) with:

  - `supabase.channel(\`bookmarks:${userId}\`)`
  - `.on('postgres_changes', { event: '*', schema: 'public', table: 'bookmarks', filter: \`user_id=eq.${userId}\` }, handler)`
  - `.subscribe()`

- **Cleanup:** the `useEffect` that registers the channel returns a teardown that runs `supabase.removeChannel(channel)` so navigations and Strict Mode remounts do not leak sockets.
- **Same-tab updates:** after a successful insert, the app merges the row returned from `.select()` so the list updates immediately even if Realtime is slow.
- **Cross-tab:** the client subscribes without a `filter` clause so delivery does not depend on filter parsing; RLS still restricts events to the signed-in user’s rows.
- If another tab never updates, confirm in Supabase **Database → Publications** (or Replication) that `bookmarks` is part of `supabase_realtime`, matching [`001_init.sql`](supabase/migrations/001_init.sql).

## Bonus features (product polish)

1. **Search** — Header search filters by **title or URL** (client-side) and stays in sync as Realtime adds or removes rows.

2. **Auto title suggestion** — When the **title field is empty** and the user leaves the **URL** field (`onBlur`), the app calls [`src/app/api/link-preview/route.ts`](src/app/api/link-preview/route.ts). The server fetches the page (with timeouts, size limits, and blocked private/loopback hosts to reduce SSRF risk) and returns a title from `og:title`, `twitter:title`, or `<title>`. This mimics “smart paste” behavior without storing extra metadata in the database.

3. **Favicons + copy link** — Each card shows a favicon via Google’s favicon service from the bookmark hostname, plus a **Copy link** action with a small toast for feedback.

## Deployment (Vercel + GitHub)

1. Push this repo to a **public** GitHub repository.
2. Import the repo in Vercel (framework: Next.js defaults).
3. Set **Environment Variables** in Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same values as Supabase project settings → API).
4. Redeploy, then add your production (and preview, if needed) URLs to Supabase **Redirect URLs** so OAuth completes on Vercel.

## Problems encountered and fixes

- **Invalid npm package name from folder name:** `create-next-app .` can fail if the parent directory name is not URL-safe. **Fix:** scaffold in a valid subfolder name, then move files to the workspace root and rename the package in `package.json`.
- **OAuth on production behind proxies:** the auth callback uses `x-forwarded-host` in production so redirects land on the public HTTPS host instead of an internal origin when applicable.
- **Session refresh:** [`src/proxy.ts`](src/proxy.ts) (Next.js 16 `proxy` convention) runs the Supabase SSR `updateSession` helper so cookies stay fresh between requests.

## One thing to improve with more time

**Editable bookmarks and tags/folders** — rename links, fix typos, and organize into collections without re-adding rows. That would need extra columns or tables, new RLS policies, and UI for editing with the same polish as add/delete.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS v4
- Supabase (Auth, Postgres, Realtime)
- Deploy: Vercel

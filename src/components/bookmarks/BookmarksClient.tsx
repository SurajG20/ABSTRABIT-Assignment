"use client";

import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { normalizeUrl } from "@/lib/urls";
import type { Bookmark } from "@/types/bookmark";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function sortBookmarks(rows: Bookmark[]): Bookmark[] {
  return [...rows].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

type Props = {
  userId: string;
  userEmail: string;
};

export default function BookmarksClient({ userId, userEmail }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [search, setSearch] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q),
    );
  }, [bookmarks, search]);

  const mergeRow = useCallback((row: Bookmark) => {
    setBookmarks((prev) => {
      const others = prev.filter((b) => b.id !== row.id);
      return sortBookmarks([...others, row]);
    });
  }, []);

  const removeById = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase
        .from("bookmarks")
        .select("id,user_id,title,url,created_at")
        .order("created_at", { ascending: false });
      if (cancelled) return;
      if (error) {
        setLoadError(error.message);
        setBookmarks([]);
      } else {
        setBookmarks(sortBookmarks((data ?? []) as Bookmark[]));
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`bookmarks:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookmarks",
          filter: `user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<Bookmark>) => {
          if (payload.eventType === "INSERT" && payload.new) {
            mergeRow(payload.new as Bookmark);
          }
          if (payload.eventType === "UPDATE" && payload.new) {
            mergeRow(payload.new as Bookmark);
          }
          if (payload.eventType === "DELETE" && payload.old?.id) {
            removeById(payload.old.id as string);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, mergeRow, removeById]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaveSuccess(false);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("Title is required.");
      return;
    }
    let normalized: string;
    try {
      normalized = normalizeUrl(urlInput);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Enter a valid http(s) URL.",
      );
      return;
    }

    setSaving(true);
    const { error } = await supabase.from("bookmarks").insert({
      user_id: userId,
      title: trimmedTitle,
      url: normalized,
    });
    setSaving(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    setTitle("");
    setUrlInput("");
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 2500);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase
      .from("bookmarks")
      .delete()
      .eq("id", deleteTarget.id);
    setDeleting(false);
    if (!error) {
      removeById(deleteTarget.id);
    }
    setDeleteTarget(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-zinc-200/80 pb-8 dark:border-zinc-800">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
              Your library
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Bookmarks
            </h1>
            <p className="mt-2 max-w-xl text-sm text-zinc-600 dark:text-zinc-400">
              Signed in as{" "}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {userEmail}
              </span>
              . Changes sync across open tabs in real time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="h-10 shrink-0 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            Sign out
          </button>
        </div>

        <div className="relative">
          <label htmlFor="search" className="sr-only">
            Search bookmarks
          </label>
          <input
            id="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or URL…"
            className="h-11 w-full rounded-xl border border-zinc-200 bg-white/90 pl-10 pr-4 text-sm text-zinc-900 shadow-sm outline-none ring-emerald-500/30 placeholder:text-zinc-400 focus:border-emerald-500/60 focus:ring-4 dark:border-zinc-700 dark:bg-zinc-950/80 dark:text-zinc-50 dark:placeholder:text-zinc-500"
          />
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        </div>
      </header>

      <section className="rounded-2xl border border-zinc-200/80 bg-white/80 p-6 shadow-sm backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/60">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Add bookmark
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Paste a link and give it a memorable title. We normalize URLs and
          require http(s).
        </p>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={handleAdd}>
          <div className="sm:col-span-2">
            <label
              htmlFor="title"
              className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
            >
              Title
            </label>
            <input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none ring-emerald-500/30 focus:border-emerald-500/60 focus:ring-4 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
              placeholder="Read later: design systems"
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="url"
              className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
            >
              URL
            </label>
            <input
              id="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none ring-emerald-500/30 focus:border-emerald-500/60 focus:ring-4 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
              placeholder="example.com/docs"
              inputMode="url"
              autoComplete="url"
            />
          </div>
          {formError && (
            <p
              role="alert"
              className="sm:col-span-2 text-sm text-red-600 dark:text-red-400"
            >
              {formError}
            </p>
          )}
          {saveSuccess && (
            <p
              role="status"
              className="sm:col-span-2 text-sm font-medium text-emerald-700 dark:text-emerald-300"
            >
              Saved. It should appear in your other tabs instantly.
            </p>
          )}
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-500 dark:hover:bg-emerald-400"
            >
              {saving ? "Saving…" : "Save bookmark"}
            </button>
          </div>
        </form>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Your bookmarks
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {loading
                ? "Loading…"
                : `${filtered.length} shown · ${bookmarks.length} total`}
            </p>
          </div>
        </div>

        {loadError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200"
          >
            {loadError}
          </p>
        )}

        {loading ? (
          <ul className="mt-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <li
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900"
              />
            ))}
          </ul>
        ) : bookmarks.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/80 px-6 py-14 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
            <p className="text-base font-medium text-zinc-800 dark:text-zinc-100">
              Nothing here yet
            </p>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Add your first bookmark above. Open another tab to this page to
              see real-time sync in action.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-white/70 px-6 py-10 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
            No bookmarks match “{search.trim()}”. Clear the search box to see
            everything again.
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {filtered.map((b) => (
              <li
                key={b.id}
                className="group flex flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white/90 p-4 shadow-sm transition hover:border-emerald-200/80 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950/70 dark:hover:border-emerald-900/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <a
                    href={b.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-base font-semibold text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-50"
                  >
                    {b.title}
                  </a>
                  <p className="mt-1 truncate text-sm text-zinc-500 dark:text-zinc-400">
                    {hostname(b.url)} · {formatRelative(b.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <a
                    href={b.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-zinc-200 px-3 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
                  >
                    Open
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({ id: b.id, title: b.title })
                    }
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-red-200 px-3 text-sm font-medium text-red-700 transition hover:bg-red-50 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/40"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-950"
          >
            <h2
              id="delete-title"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
            >
              Delete bookmark?
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              This removes{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {deleteTarget.title}
              </span>{" "}
              from your account. You cannot undo this.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-10 rounded-xl px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                className={cn(
                  "h-10 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60",
                )}
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function hostname(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function formatRelative(iso: string) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return d.toLocaleDateString();
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.2-3.2" />
    </svg>
  );
}

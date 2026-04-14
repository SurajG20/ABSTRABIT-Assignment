"use client";

import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { normalizeUrl } from "@/lib/urls";
import type { Bookmark } from "@/types/bookmark";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function sortBookmarks(rows: Bookmark[]): Bookmark[] {
  return [...rows].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

function displayNameFromEmail(email: string): string {
  const local = email.includes("@") ? email.split("@")[0]! : email;
  if (!local) return "there";
  return local
    .split(/[._-]/)
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase())
    .join(" ");
}

function initials(email: string): string {
  const name = displayNameFromEmail(email);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "?";
}

function timeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function countAddedToday(items: Bookmark[]): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return items.filter((b) => new Date(b.created_at) >= start).length;
}

function faviconSrc(host: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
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
  const [previewLoading, setPreviewLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<
    "connecting" | "live" | "error"
  >("connecting");

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const touchLastSynced = useCallback(() => {
    setLastSyncedAt(new Date());
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q),
    );
  }, [bookmarks, search]);

  const mergeRow = useCallback(
    (row: Bookmark) => {
      touchLastSynced();
      setBookmarks((prev) => {
        const others = prev.filter((b) => b.id !== row.id);
        return sortBookmarks([...others, row]);
      });
    },
    [touchLastSynced],
  );

  const removeById = useCallback(
    (id: string) => {
      touchLastSynced();
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    },
    [touchLastSynced],
  );

  const loadBookmarks = useCallback(
    async ({ showLoading }: { showLoading: boolean } = { showLoading: true }) => {
      if (showLoading) setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase
        .from("bookmarks")
        .select("id,user_id,title,url,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) {
        setLoadError(error.message);
        if (showLoading) {
          setBookmarks([]);
        }
      } else {
        setBookmarks(sortBookmarks((data ?? []) as Bookmark[]));
        touchLastSynced();
      }
      if (showLoading) setLoading(false);
    },
    [supabase, touchLastSynced, userId],
  );

  useEffect(() => {
    void loadBookmarks({ showLoading: true });
  }, [loadBookmarks]);

  useEffect(() => {
    function resyncAfterTabChange() {
      if (document.visibilityState === "visible") {
        void loadBookmarks({ showLoading: false });
      }
    }
    function resyncAfterFocus() {
      void loadBookmarks({ showLoading: false });
    }
    window.addEventListener("focus", resyncAfterFocus);
    window.addEventListener("online", resyncAfterFocus);
    document.addEventListener("visibilitychange", resyncAfterTabChange);
    return () => {
      window.removeEventListener("focus", resyncAfterFocus);
      window.removeEventListener("online", resyncAfterFocus);
      document.removeEventListener("visibilitychange", resyncAfterTabChange);
    };
  }, [loadBookmarks]);

  useEffect(() => {
    const channelName = `bookmarks-realtime:${userId}:${Math.random().toString(36).slice(2, 10)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookmarks",
          filter: `user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresChangesPayload<Bookmark>) => {
          if (
            (payload.eventType === "INSERT" || payload.eventType === "UPDATE") &&
            payload.new?.user_id !== userId
          ) {
            return;
          }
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
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("live");
          void loadBookmarks({ showLoading: false });
          return;
        }
        if (
          status === "CLOSED" ||
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT"
        ) {
          setRealtimeStatus("error");
        } else {
          setRealtimeStatus("connecting");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, mergeRow, removeById, loadBookmarks]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function suggestTitleFromUrl() {
    if (title.trim() !== "" || !urlInput.trim()) return;
    setPreviewLoading(true);
    try {
      const q = encodeURIComponent(urlInput.trim());
      const res = await fetch(`/api/link-preview?url=${q}`);
      const data = (await res.json()) as { title?: string | null };
      if (data.title) setTitle(data.title);
    } catch {
      /* ignore */
    } finally {
      setPreviewLoading(false);
    }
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
    const { data: inserted, error } = await supabase
      .from("bookmarks")
      .insert({
        user_id: userId,
        title: trimmedTitle,
        url: normalized,
      })
      .select("id,user_id,title,url,created_at")
      .single();
    setSaving(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    if (inserted) {
      mergeRow(inserted as Bookmark);
    }

    setTitle("");
    setUrlInput("");
    setSaveSuccess(true);
    touchLastSynced();
    window.setTimeout(() => setSaveSuccess(false), 2800);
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

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied to clipboard");
    } catch {
      setToast("Could not copy — try again");
    }
    window.setTimeout(() => setToast(null), 2200);
  }

  const firstName = displayNameFromEmail(userEmail);
  const addedToday = countAddedToday(bookmarks);

  return (
    <div className="min-h-full pb-24">
      <header className="sticky top-0 z-30 border-b border-app-border bg-app-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-app-muted">
              Smart Bookmark
            </p>
            <h1 className="mt-0.5 truncate text-xl font-semibold tracking-tight text-app-text sm:text-2xl">
              {timeGreeting()}, {firstName}{" "}
              <span className="font-normal text-app-muted" aria-hidden>
                👋
              </span>
            </h1>
          </div>
          <div className="flex flex-1 flex-col gap-3 sm:max-w-xl sm:flex-row sm:items-center sm:justify-end">
            <div className="relative w-full sm:max-w-xs">
              <label htmlFor="search" className="sr-only">
                Search bookmarks
              </label>
              <input
                id="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or URL…"
                className="h-10 w-full rounded-xl border border-app-border bg-app-card pl-9 pr-3 text-sm text-app-text shadow-sm outline-none ring-blue-600/20 placeholder:text-app-muted focus:border-blue-500 focus:ring-4"
              />
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-app-muted" />
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="h-10 shrink-0 rounded-xl border border-app-border bg-app-card px-4 text-sm font-medium text-app-text shadow-sm transition hover:bg-slate-50"
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Total bookmarks"
            value={loading ? "—" : String(bookmarks.length)}
          />
          <StatCard
            label="Added today"
            value={loading ? "—" : String(addedToday)}
          />
          <StatCard
            label="Last synced"
            value={
              loading
                ? "—"
                : lastSyncedAt
                  ? formatShortTime(lastSyncedAt)
                  : "Live"
            }
            hint={
              !loading
                ? realtimeStatus === "live"
                  ? "Realtime channel active"
                  : realtimeStatus === "connecting"
                    ? "Connecting realtime..."
                    : "Realtime disconnected"
                : undefined
            }
          />
        </section>

        <section className="rounded-2xl border border-app-border bg-app-card p-6 shadow-sm ring-1 ring-slate-900/5 sm:p-8">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-app-text">
                Add new bookmark
              </h2>
              <p className="mt-1 text-sm text-app-muted">
                Paste a URL — we can suggest a page title when you leave the URL
                field (if title is empty).
              </p>
            </div>
          </div>
          <form className="mt-6 space-y-5" onSubmit={handleAdd}>
            <div>
              <label
                htmlFor="url"
                className="flex items-center gap-2 text-xs font-medium text-app-muted"
              >
                <LinkIcon className="size-3.5 text-blue-600" />
                URL
              </label>
              <div className="relative mt-1.5">
                <input
                  id="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onBlur={() => void suggestTitleFromUrl()}
                  className="h-11 w-full rounded-xl border border-app-border bg-slate-50/80 pl-3 pr-10 text-sm text-app-text outline-none ring-blue-600/15 transition focus:border-blue-500 focus:bg-app-card focus:ring-4"
                  placeholder="https://github.com or notion.so"
                  inputMode="url"
                  autoComplete="url"
                />
                {previewLoading && (
                  <span className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="title"
                className="flex items-center gap-2 text-xs font-medium text-app-muted"
              >
                <TypeIcon className="size-3.5 text-blue-600" />
                Title
              </label>
              <input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-app-border bg-slate-50/80 px-3 text-sm text-app-text outline-none ring-blue-600/15 transition focus:border-blue-500 focus:bg-app-card focus:ring-4"
                placeholder="e.g. GitHub · Build software better"
                autoComplete="off"
              />
            </div>
            {formError && (
              <p role="alert" className="text-sm text-red-600">
                {formError}
              </p>
            )}
            {saveSuccess && (
              <p
                role="status"
                className="text-sm font-medium text-emerald-600"
              >
                Saved — other tabs update instantly.
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <span className="inline-flex items-center gap-2">
                  <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Saving…
                </span>
              ) : (
                "Save bookmark"
              )}
            </button>
          </form>
        </section>

        <section>
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="text-lg font-semibold text-app-text">Library</h2>
            <p className="text-sm text-app-muted">
              {loading
                ? "Loading your bookmarks…"
                : `${filtered.length} shown of ${bookmarks.length}`}
            </p>
          </div>

          {loadError && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {loadError}
            </p>
          )}

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-2xl bg-slate-200/60"
                />
              ))}
            </div>
          ) : bookmarks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-app-border bg-app-card px-6 py-16 text-center shadow-sm">
              <div className="flex size-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <BookmarkGlyph className="size-8" />
              </div>
              <p className="mt-6 text-lg font-semibold text-app-text">
                No bookmarks yet
              </p>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-app-muted">
                Start by saving your first link above. Open this page in another
                tab to watch real-time sync when you add or remove items.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-app-border bg-app-card px-6 py-12 text-center text-sm text-app-muted shadow-sm">
              No results for &ldquo;{search.trim()}&rdquo;. Try a different search
              term.
            </div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((b) => {
                const host = hostname(b.url);
                return (
                  <li
                    key={b.id}
                    className="flex flex-col rounded-2xl border border-app-border bg-app-card p-5 shadow-sm ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="flex items-start gap-3">
                      <Image
                        src={faviconSrc(host)}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="mt-0.5 size-10 shrink-0 rounded-lg border border-app-border bg-slate-50 object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <a
                          href={b.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="line-clamp-2 text-base font-semibold leading-snug text-app-text underline-offset-2 hover:text-blue-600 hover:underline"
                        >
                          {b.title}
                        </a>
                        <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-app-muted">
                          {host}
                        </span>
                      </div>
                    </div>
                    <a
                      href={b.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 line-clamp-2 break-all text-xs leading-relaxed text-blue-600 hover:underline"
                    >
                      {b.url}
                    </a>
                    <p className="mt-2 text-xs text-app-muted">
                      Added {formatRelative(b.created_at)}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-app-border pt-4">
                      <a
                        href={b.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-app-border bg-white text-xs font-medium text-app-text transition hover:bg-slate-50 sm:flex-none sm:px-3"
                      >
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() => void copyUrl(b.url)}
                        className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-app-border bg-white text-xs font-medium text-app-text transition hover:bg-slate-50 sm:flex-none sm:px-3"
                      >
                        Copy link
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: b.id, title: b.title })
                        }
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-red-100 bg-red-50 px-3 text-xs font-medium text-red-700 transition hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl border border-app-border bg-app-card px-4 py-3 text-sm font-medium text-app-text shadow-lg ring-1 ring-slate-900/10"
        >
          {toast}
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="w-full max-w-md rounded-2xl border border-app-border bg-app-card p-6 shadow-2xl ring-1 ring-slate-900/10"
          >
            <h2
              id="delete-title"
              className="text-lg font-semibold text-app-text"
            >
              Delete bookmark?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-app-muted">
              This removes{" "}
              <span className="font-medium text-app-text">
                {deleteTarget.title}
              </span>{" "}
              from your account. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-10 rounded-xl px-4 text-sm font-medium text-app-muted transition hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                className={cn(
                  "h-10 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60",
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

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-app-border bg-app-card p-5 shadow-sm ring-1 ring-slate-900/5">
      <p className="text-xs font-medium uppercase tracking-wide text-app-muted">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-app-text">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-app-muted">{hint}</p>}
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

function formatShortTime(d: Date) {
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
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

function LinkIcon({ className }: { className?: string }) {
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
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function TypeIcon({ className }: { className?: string }) {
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
      <path d="M4 7V4h16v3" />
      <path d="M9 20h6" />
      <path d="M12 4v16" />
    </svg>
  );
}

function BookmarkGlyph({ className }: { className?: string }) {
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
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </svg>
  );
}

"use client";

import { createClient } from "@/lib/supabase/client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

export default function LoginForm() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function signInWithGoogle() {
    setPending(true);
    setMessage(null);
    const supabase = createClient();
    const origin = window.location.origin;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${origin}/auth/callback?next=/bookmarks`,
      },
    });
    if (oauthError) {
      setMessage(oauthError.message);
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8 rounded-2xl border border-zinc-200/80 bg-white/80 p-8 shadow-sm backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/80">
      <div className="space-y-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">
          Bookmark Manager
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Sign in with Google
        </h1>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          No passwords. We only use Google to identify your account and keep
          your bookmarks private.
        </p>
      </div>

      {(error || message) && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
        >
          {error === "auth"
            ? "We could not complete sign-in. Please try again."
            : message}
        </div>
      )}

      <button
        type="button"
        onClick={() => void signInWithGoogle()}
        disabled={pending}
        className="inline-flex h-12 items-center justify-center gap-3 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        {pending ? (
          <span className="inline-flex items-center gap-2">
            <span
              className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white dark:border-zinc-900/30 dark:border-t-zinc-900"
              aria-hidden
            />
            Redirecting…
          </span>
        ) : (
          "Continue with Google"
        )}
      </button>
    </div>
  );
}

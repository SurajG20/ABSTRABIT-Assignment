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
    <div className="w-full max-w-lg rounded-2xl border border-app-border bg-app-card px-8 py-9 shadow-xl shadow-slate-200/50 ring-1 ring-slate-900/5 sm:px-10 sm:py-10">
      <div className="space-y-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">
          Smart Bookmark
        </p>
        <h1 className="text-[2rem] font-semibold leading-tight tracking-tight text-app-text">
          Save and organize links
        </h1>
        <p className="mx-auto max-w-md text-sm leading-relaxed text-app-muted">
          Sign in with Google to sync bookmarks securely across your devices and
          browser tabs.
        </p>
      </div>

      {(error || message) && (
        <div
          role="alert"
          className="mt-7 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-800"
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
        className="mt-9 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-app-border bg-white text-sm font-medium text-app-text shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <span className="inline-flex items-center gap-2 text-app-muted">
            <span
              className="size-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600"
              aria-hidden
            />
            Redirecting…
          </span>
        ) : (
          <>
            <GoogleIcon className="size-5 shrink-0" />
            Continue with Google
          </>
        )}
      </button>

      <p className="mt-7 text-center text-xs leading-relaxed text-app-muted">
        By continuing, you agree to use this demo app under your Google account.
        Bookmarks are private to you.
      </p>
    </div>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

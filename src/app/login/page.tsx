import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import LoginForm from "./login-form";

export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    redirect("/bookmarks");
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-br from-blue-50 via-slate-50 to-slate-100 lg:flex-row">
      <aside className="relative hidden overflow-hidden lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:border-r lg:border-app-border lg:bg-app-card lg:px-14 lg:py-12 xl:px-20">
        <div
          className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-blue-500/10 blur-3xl"
          aria-hidden
        />
        <div className="relative max-w-xl">
          <p className="text-sm font-semibold tracking-tight text-blue-600">
            Smart Bookmark
          </p>
          <h1 className="mt-5 max-w-lg text-4xl font-semibold leading-tight tracking-tight text-app-text xl:text-5xl">
            Save links beautifully.
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-app-muted xl:text-lg">
            Access anywhere, stay organized, and keep every tab in sync in real
            time.
          </p>
        </div>
        <ul className="relative mt-14 max-w-lg space-y-4 text-sm text-app-muted">
          <li className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <CheckIcon className="size-4" />
            </span>
            Private by default — your links stay yours
          </li>
          <li className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <CheckIcon className="size-4" />
            </span>
            Google sign-in — no passwords to manage
          </li>
          <li className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <CheckIcon className="size-4" />
            </span>
            Instant sync across open tabs
          </li>
        </ul>
        <p className="relative text-xs text-app-muted">
          Built for focus. Designed like the tools you love.
        </p>
      </aside>

      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8 lg:px-12">
        <Suspense
          fallback={
            <div className="h-56 w-full max-w-md animate-pulse rounded-2xl bg-white/60 shadow-sm ring-1 ring-app-border" />
          }
        >
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

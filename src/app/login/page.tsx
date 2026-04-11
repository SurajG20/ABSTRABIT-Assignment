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
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      <Suspense
        fallback={
          <div className="h-48 w-full max-w-md animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900" />
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}

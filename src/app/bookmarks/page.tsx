import BookmarksClient from "@/components/bookmarks/BookmarksClient";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function BookmarksPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <BookmarksClient
      userId={user.id}
      userEmail={user.email ?? user.user_metadata?.full_name ?? "Account"}
    />
  );
}

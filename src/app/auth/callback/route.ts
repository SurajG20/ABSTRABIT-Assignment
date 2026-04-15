import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

function isLocalHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  );
}

function normalizeBaseUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed.replace(/\/$/, "");
  }
  return `https://${trimmed.replace(/\/$/, "")}`;
}

function envBaseUrlCandidate(): string | null {
  return (
    normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeBaseUrl(process.env.SITE_URL) ??
    normalizeBaseUrl(process.env.VERCEL_URL) ??
    normalizeBaseUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL)
  );
}

/**
 * After OAuth, redirect must match the host the user actually hit (Vercel preview vs prod).
 * Never prefer NEXT_PUBLIC_SITE_URL when it points at localhost in a deployed build — that
 * value is often left from local .env and is inlined at build time.
 */
function resolvePublicBaseUrl(request: Request): string {
  const reqUrl = new URL(request.url);
  const forwardedHost = firstHeaderValue(request.headers.get("x-forwarded-host"));
  const forwardedProto =
    firstHeaderValue(request.headers.get("x-forwarded-proto")) ?? "https";

  if (forwardedHost) {
    const useHttp = isLocalHost(forwardedHost);
    const proto = useHttp ? "http" : forwardedProto === "http" ? "https" : forwardedProto;
    return `${proto}://${forwardedHost}`;
  }

  if (reqUrl.hostname && !isLocalHost(reqUrl.hostname)) {
    return reqUrl.origin;
  }

  const fromEnv = envBaseUrlCandidate();
  const onVercel = process.env.VERCEL === "1";
  const isProdBuild = process.env.NODE_ENV === "production";

  if (fromEnv) {
    try {
      const host = new URL(fromEnv).hostname;
      if (isLocalHost(host) && (onVercel || isProdBuild)) {
        /* ignore localhost env on deployed app */
      } else {
        return fromEnv;
      }
    } catch {
      /* ignore */
    }
  }

  return reqUrl.origin;
}

function resolveNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/")) return "/bookmarks";
  if (rawNext.startsWith("//")) return "/bookmarks";
  return rawNext;
}

const log = (...args: unknown[]) => console.log("[auth/callback]", ...args);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextPath = resolveNextPath(url.searchParams.get("next"));
  const baseUrl = resolvePublicBaseUrl(request);

  log("GET", {
    requestUrl: url.href,
    hostHeader: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    vercel: process.env.VERCEL,
    nodeEnv: process.env.NODE_ENV,
    hasNextPublicSiteUrl: Boolean(process.env.NEXT_PUBLIC_SITE_URL),
    codePresent: Boolean(code),
    nextPath,
    baseUrl,
  });

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          },
        },
      },
    );
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const redirectTo = new URL(nextPath, baseUrl).href;
      log("exchange ok, redirect", redirectTo);
      return NextResponse.redirect(new URL(nextPath, baseUrl));
    }
    log("exchange failed", { message: error.message, name: error.name });
  } else {
    log("no code param");
  }

  const fallback = new URL("/login?error=auth", baseUrl).href;
  log("redirect login (error)", fallback);
  return NextResponse.redirect(new URL("/login?error=auth", baseUrl));
}

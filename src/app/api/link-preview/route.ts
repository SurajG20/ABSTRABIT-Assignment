import { normalizeUrl } from "@/lib/urls";
import { NextResponse } from "next/server";

function isBlockedHostname(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "[::1]" || h === "0.0.0.0") return true;
  if (h.endsWith(".local")) return true;
  if (h === "127.0.0.1" || h.startsWith("127.")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
    if (a === 0) return true;
  }
  return false;
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'");
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("url");
  if (!raw?.trim()) {
    return NextResponse.json({ error: "Missing url" }, { status: 400 });
  }

  let href: string;
  let host: string;
  try {
    href = normalizeUrl(raw);
    host = new URL(href).hostname;
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (isBlockedHostname(host)) {
    return NextResponse.json({ error: "URL not allowed" }, { status: 403 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(href, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "SmartBookmarkLinkPreview/1.0",
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json({ title: null });
    }

    const text = (await res.text()).slice(0, 250_000);
    const og = text.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i,
    );
    const tw = text.match(
      /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']*)["']/i,
    );
    const titleTag = text.match(/<title[^>]*>([^<]*)<\/title>/i);
    const rawTitle = (og?.[1] || tw?.[1] || titleTag?.[1] || "").trim();
    const title = rawTitle
      ? decodeBasicEntities(rawTitle.replace(/\s+/g, " "))
      : null;

    return NextResponse.json({ title });
  } catch {
    clearTimeout(timeout);
    return NextResponse.json({ title: null });
  }
}

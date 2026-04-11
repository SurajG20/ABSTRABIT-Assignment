const DANGEROUS_SCHEME = /^(javascript|data|vbscript|file|blob|about):/i;

const MAX_URL_LENGTH = 2048;

function looksLikeIpv4(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

function looksLikeIpv6Host(host: string): boolean {
  return host.startsWith("[") && host.includes("]");
}

function isLocalHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h === "127.0.0.1" ||
    h === "[::1]" ||
    h === "::1"
  );
}

function hostnameHasValidShape(host: string): boolean {
  if (!host || host.length > 253) return false;
  if (isLocalHost(host) || looksLikeIpv4(host) || looksLikeIpv6Host(host)) {
    return true;
  }
  if (!host.includes(".")) {
    return false;
  }
  const labels = host.split(".");
  if (labels.some((l) => l.length === 0 || l.length > 63)) return false;
  const tld = labels[labels.length - 1]!;
  if (tld.length < 2) return false;
  return true;
}

/**
 * Normalizes and validates a bookmark URL (https by default, http(s) only).
 * @throws Error with a short, user-facing message when invalid
 */
export function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (!t) {
    throw new Error("URL is required");
  }
  if (t.length > MAX_URL_LENGTH) {
    throw new Error(`URL is too long (max ${MAX_URL_LENGTH} characters)`);
  }
  if (/\s/.test(t)) {
    throw new Error("URL must not contain spaces or line breaks");
  }
  if (DANGEROUS_SCHEME.test(t)) {
    throw new Error("Only http and https links are allowed");
  }

  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;

  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new Error("Enter a valid web address (e.g. github.com or https://…)");
  }

  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http and https links are allowed");
  }

  if (u.username !== "" || u.password !== "") {
    throw new Error("URLs with a username or password are not allowed");
  }

  const host = u.hostname;
  if (!host) {
    throw new Error("That link is missing a site name (hostname)");
  }

  if (!hostnameHasValidShape(host)) {
    throw new Error(
      "Use a full site address (e.g. vercel.com), not a single word",
    );
  }

  u.hash = "";

  return u.href;
}

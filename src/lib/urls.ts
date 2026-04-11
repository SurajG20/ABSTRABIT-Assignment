export function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (!t) {
    throw new Error("URL is required");
  }
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  const u = new URL(withScheme);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed");
  }
  return u.href;
}

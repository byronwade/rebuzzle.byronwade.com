const development = process.env.NODE_ENV === "development";
export const SECURITY_HEADERS: Record<string, string> = {
  "X-DNS-Prefetch-Control": "on",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "X-XSS-Protection": "1; mode=block",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "Strict-Transport-Security": development
    ? "max-age=0"
    : "max-age=31536000; includeSubDomains; preload",
  "Content-Security-Policy": [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https: blob:",
    `connect-src 'self' https://cloudflareinsights.com${development ? " ws: wss:" : ""}`,
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "upgrade-insecure-requests",
  ].join("; "),
};
export function applyResponsePolicy(request: Request, original: Response) {
  const response = new Response(original.body, original);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    // A private link can opt out of referrers even for same-origin requests.
    if (name === "Referrer-Policy" && response.headers.get(name) === "no-referrer") continue;
    response.headers.set(name, value);
  }
  const url = new URL(request.url);
  const publicPage =
    /^\/(blog(?:\/[^/]+)?|puzzles\/[^/]+|how-it-works|privacy|terms|rebuzzle-vs-wordle)\/?$/.test(
      url.pathname
    );
  if (
    response.headers.has("Set-Cookie") ||
    request.headers.has("Authorization") ||
    request.headers.has("Cookie")
  )
    response.headers.set("Cache-Control", "private, no-store");
  else if (!response.headers.has("Cache-Control"))
    response.headers.set(
      "Cache-Control",
      publicPage && response.status === 200
        ? "public, max-age=0, s-maxage=60, stale-while-revalidate=300"
        : "private, no-store"
    );
  return response;
}

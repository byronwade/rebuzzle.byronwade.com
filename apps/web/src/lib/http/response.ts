export type CookieOptions = {
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | boolean;
};
export function serializeCookie(name: string, value: string, options: CookieOptions = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (options.path) parts.push(`Path=${options.path}`);
  if (options.domain) parts.push(`Domain=${options.domain}`);
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite)
    parts.push(`SameSite=${options.sameSite === true ? "Strict" : options.sameSite}`);
  return parts.join("; ");
}
/** Web responses with the app's existing cookie helper contract. */
export class HttpResponse extends Response {
  cookies = {
    set: (name: string, value: string, options: CookieOptions = {}) => {
      this.headers.append("Set-Cookie", serializeCookie(name, value, options));
    },
    delete: (name: string) => {
      this.headers.append("Set-Cookie", serializeCookie(name, "", { path: "/", maxAge: 0 }));
    },
  };
  static json(value: unknown, init?: ResponseInit) {
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type"))
      headers.set("Content-Type", "application/json; charset=utf-8");
    return new HttpResponse(JSON.stringify(value), { ...init, headers });
  }
  static redirect(url: string | URL, status = 307) {
    return new HttpResponse(null, { status, headers: { Location: String(url) } });
  }
}
export class HttpRequest extends Request {
  get requestUrl() {
    return new URL(this.url);
  }
  get cookies() {
    const values = new Map<string, string>(
      (this.headers.get("Cookie") ?? "").split(";").flatMap((item): [string, string][] => {
        const index = item.indexOf("=");
        return index < 0 ? [] : [[item.slice(0, index).trim(), item.slice(index + 1)]];
      })
    );
    return {
      get: (name: string) => (values.has(name) ? { name, value: values.get(name)! } : undefined),
    };
  }
}

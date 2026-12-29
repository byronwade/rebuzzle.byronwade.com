import {
  deleteCookie,
  getCookie,
  getRequest,
  getRequestHeaders,
  setCookie,
} from "@tanstack/react-start/server";
import type { CookieOptions } from "@/lib/http/response";

export { getRequest };
export async function cookies() {
  return {
    get: (name: string) => {
      const value = getCookie(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options?: CookieOptions) => setCookie(name, value, options),
    delete: (name: string) => deleteCookie(name),
  };
}
export async function headers() {
  return new Headers(getRequestHeaders());
}

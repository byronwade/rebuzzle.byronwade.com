import { HttpRequest } from "@/lib/http/response";
/** Preserve handler contracts while Start owns matching and method dispatch. */
export function invokeHandler(
  handler: (...args: any[]) => Response | Promise<Response>,
  request: Request,
  params: Record<string, string>
) {
  return handler(new HttpRequest(request), { params: Promise.resolve(params) });
}

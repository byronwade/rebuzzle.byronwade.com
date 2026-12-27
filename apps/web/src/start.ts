import { waitUntil } from "cloudflare:workers";
import { createMiddleware, createStart } from "@tanstack/react-start";
import { type RequestScope, requestScope } from "@/server/request-scope";
import { applyResponsePolicy } from "@/server/security";

const requestPolicy = createMiddleware().server(async ({ request, next }) => {
  const scope: RequestScope = { pending: [] };
  return requestScope.run(scope, async () => {
    try {
      const result = await next();
      return { ...result, response: applyResponsePolicy(request, result.response) };
    } finally {
      waitUntil(
        (async () => {
          await Promise.allSettled(scope.pending);
          await scope.client?.close();
        })()
      );
    }
  });
});
export const startInstance = createStart(() => ({ requestMiddleware: [requestPolicy] }));

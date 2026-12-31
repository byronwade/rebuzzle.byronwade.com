import { waitUntil } from "cloudflare:workers";
import { createMiddleware, createStart } from "@tanstack/react-start";
import { publicError } from "@/server/public-error";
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
const privateErrors = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    throw publicError(error);
  }
});
export const startInstance = createStart(() => ({
  requestMiddleware: [requestPolicy],
  functionMiddleware: [privateErrors],
}));

import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { resolvePlusStatus } from "@/lib/storekit/plus-entitlement";

const NO_STORE = { "Cache-Control": "private, no-store" };

async function handle(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if (!auth) {
    return HttpResponse.json(
      { success: false, error: "Not authenticated" },
      { status: 401, headers: NO_STORE }
    );
  }
  const status = await resolvePlusStatus(request);
  return HttpResponse.json(
    {
      success: true,
      hasPlus: status.hasPlus,
      linkedAccount: status.linkedAccount,
      isGuest: Boolean(auth.isGuestToken),
    },
    { headers: NO_STORE }
  );
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

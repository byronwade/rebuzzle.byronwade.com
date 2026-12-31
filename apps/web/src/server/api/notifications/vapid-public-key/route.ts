import { HttpResponse } from "@/lib/http/response";
import { pushCredentials } from "@/lib/notifications/browser-push";

export async function GET() {
  const config = pushCredentials();
  const headers = { "Cache-Control": "no-store" };
  return config
    ? HttpResponse.json({ vapidPublicKey: config.publicKey }, { headers })
    : HttpResponse.json({ error: "Browser reminders are unavailable." }, { status: 503, headers });
}

export function OPTIONS() {
  return new HttpResponse(null, { status: 204, headers: { Allow: "GET, OPTIONS" } });
}

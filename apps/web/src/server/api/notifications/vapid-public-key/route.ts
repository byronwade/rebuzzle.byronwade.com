import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";

export async function GET() {
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;

  if (!vapidPublicKey) {
    return HttpResponse.json(
      { error: "VAPID public key not configured" },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }

  return HttpResponse.json(
    { vapidPublicKey },
    {
      headers: {
        "Cache-Control": buildCacheControl({
          public: true,
          maxAge: 86400,
          sMaxAge: 86400,
          staleWhileRevalidate: 604800,
        }),
      },
    }
  );
}

export async function OPTIONS() {
  return new HttpResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

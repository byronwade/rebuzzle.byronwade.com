jest.mock("@/server/request", () => ({
  cookies: jest.fn(),
  getRequest: jest.fn(),
  headers: jest.fn(),
}));

import { cookies, getRequest, headers } from "@/server/request";
import { resolveRequestTimeZone } from "../timezone";

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(cookies).mockResolvedValue({ get: () => undefined } as never);
  jest.mocked(headers).mockResolvedValue(new Headers() as never);
  jest.mocked(getRequest).mockReturnValue({} as never);
});

const fromCloudflare = (timezone?: string) =>
  jest.mocked(getRequest).mockReturnValue({ cf: { timezone } } as never);

it("accepts a valid explicit device time zone before the one Cloudflare reports", async () => {
  jest
    .mocked(headers)
    .mockResolvedValue(new Headers({ "x-rebuzzle-time-zone": "America/Denver" }) as never);
  fromCloudflare("Europe/Paris");

  await expect(resolveRequestTimeZone()).resolves.toBe("America/Denver");
});

it("uses the zone Cloudflare reports on a first visit, before there is a cookie", async () => {
  fromCloudflare("America/Los_Angeles");

  await expect(resolveRequestTimeZone()).resolves.toBe("America/Los_Angeles");
});

it("falls back to UTC when nothing usable is known", async () => {
  await expect(resolveRequestTimeZone()).resolves.toBe("UTC");
  fromCloudflare(undefined);
  await expect(resolveRequestTimeZone()).resolves.toBe("UTC");
  fromCloudflare("Mars/Phobos");
  await expect(resolveRequestTimeZone()).resolves.toBe("UTC");
});

it("ignores invalid explicit zones and keeps the cookie preference", async () => {
  jest.mocked(cookies).mockResolvedValue({ get: () => ({ value: "Europe/Paris" }) } as never);
  jest
    .mocked(headers)
    .mockResolvedValue(new Headers({ "x-rebuzzle-time-zone": "Mars/Phobos" }) as never);

  await expect(resolveRequestTimeZone()).resolves.toBe("Europe/Paris");
});

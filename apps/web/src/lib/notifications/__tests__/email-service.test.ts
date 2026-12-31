/** What reaches the mail provider: every finished email, its headers and its subject. */

const send = jest.fn();

jest.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
jest.mock("@/lib/env", () => ({ getAppUrl: () => "https://rebuzzle.test" }));
// The real renderer loads react-dom with import(), which Jest can't run.
jest.mock("@/lib/emails/render", () => ({
  renderEmailTemplateSync: async (component: never) => {
    const html: string = require("react-dom/server").renderToStaticMarkup(component);
    return { html, text: html.replace(/<[^>]+>/g, " ") };
  },
}));

import {
  sendBlogPostEmail,
  sendDailyPuzzleEmail,
  sendNotificationWelcomeEmail,
  sendPasswordChangeEmail,
  sendPasswordResetEmail,
  sendSignupWelcomeEmail,
  sendStreakAtRiskEmail,
} from "../email-service";
import { unsubscribeRecipient } from "../unsubscribe-token";

const address = "mika+daily@example.com";
const puzzleUrl = "https://rebuzzle.test/";
const originalEnv = process.env;

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: { id: "sent" }, error: null });
  process.env = {
    ...originalEnv,
    RESEND_API_KEY: "test",
    AUTH_SECRET: "test-only-mock-reminder-delivery-secret",
    NEXT_PUBLIC_APP_URL: "https://rebuzzle.test",
  };
});

afterAll(() => {
  process.env = originalEnv;
});

/** The last email, with its text on one line. */
const lastEmail = () => {
  const { html, text, headers, subject } = send.mock.lastCall[0];
  return { html, headers, subject, text: text.replace(/[\s\u00a0]+/g, " ") };
};

it("gives every reminder an unsubscribe link and a button for the mail app", async () => {
  for (const sendOne of [
    () => sendDailyPuzzleEmail(address, puzzleUrl, {}),
    () => sendStreakAtRiskEmail(address, { currentStreak: 12, puzzleUrl }),
    () => sendBlogPostEmail(address, { postTitle: "A post", postExcerpt: "", postUrl: puzzleUrl }),
    () => sendNotificationWelcomeEmail(address, "recap"),
    () => sendSignupWelcomeEmail(address, "Mika"),
  ]) {
    expect(await sendOne()).toMatchObject({ success: true });
    const { html, headers } = lastEmail();
    const url = new URL(headers["List-Unsubscribe"].slice(1, -1));
    const token = url.searchParams.get("token") ?? "";
    expect(await unsubscribeRecipient(token)).toBe(address);
    expect(html).toContain(`https://rebuzzle.test/unsubscribe?token=${token}`);
    expect(html).not.toContain("unsubscribe?email=");
    expect(headers).toEqual({
      "List-Unsubscribe": `<https://rebuzzle.test/api/notifications/email/unsubscribe?token=${token}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  }
});

it("never sends a reminder without a working unsubscribe link", async () => {
  delete process.env.AUTH_SECRET;
  expect(await sendDailyPuzzleEmail(address, puzzleUrl, {})).toMatchObject({ success: false });
  expect(send).not.toHaveBeenCalled();
});

it("offers no way to turn off mail about the account itself", async () => {
  await sendPasswordResetEmail(address, "Mika", "https://rebuzzle.test/reset?token=x");
  expect(lastEmail().headers).toBeUndefined();
  expect(lastEmail().html).not.toContain("nsubscribe");
  await sendPasswordChangeEmail(address, "Mika", new Date("2026-12-29T09:44:00Z"));
  expect(lastEmail().html).not.toContain("nsubscribe");
  expect(lastEmail().text).toContain("December 29, 2026 at 9:44 AM UTC");
});

it("shows a player their next level, and says nothing about one that isn't counted yet", async () => {
  await sendDailyPuzzleEmail(address, puzzleUrl, {
    username: "Mika",
    difficulty: "Hard",
    xp: 3340,
  });
  expect(lastEmail().text).toContain("Mika, you have three scored guesses");
  expect(lastEmail().text).toMatch(/Difficulty Hard Level 13 60 XP to level 14/);
  await sendDailyPuzzleEmail(address, puzzleUrl, { difficulty: "Hard" });
  expect(lastEmail().text).toContain("You have three scored guesses");
  expect(lastEmail().text).not.toMatch(/Level|XP/);
});

it("tells someone who stopped playing why it comes less often", async () => {
  const text = async (pace?: "daily" | "weekly" | "last") => {
    await sendDailyPuzzleEmail(address, puzzleUrl, { pace });
    return lastEmail().text;
  };
  expect(await text()).not.toContain("haven’t played");
  expect(await text("daily")).not.toContain("haven’t played");
  expect(await text("weekly")).toContain("this email comes once a week now");
  expect(await text("last")).toContain("this is the last one until you play again");
});

it("tells a streak where it is going, never what there is to lose", async () => {
  await sendStreakAtRiskEmail(address, { currentStreak: 12, puzzleUrl });
  const { text, subject } = lastEmail();
  expect(text).toContain("your streak reaches 13 days");
  expect(`${subject} ${text}`).not.toMatch(/los(e|t|ing)|risk|needs you|last chance/i);
});

it("reports a refused email without logging the address", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  send.mockResolvedValue({
    data: null,
    error: { name: "validation_error", message: `Invalid address ${address}` },
  });
  expect(await sendDailyPuzzleEmail(address, puzzleUrl, {})).toMatchObject({ success: false });
  expect(JSON.stringify(log.mock.calls)).not.toContain("mika");
  log.mockRestore();
});

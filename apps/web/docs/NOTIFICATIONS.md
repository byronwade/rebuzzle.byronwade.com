# Notifications

Rebuzzle reminds players in three places. Players choose each one, and each one can be turned off
where it was turned on.

| Channel | Who gets it | When |
| --- | --- | --- |
| Email | Anyone who picks one of three emails in Settings | Once a day at most |
| Browser notification | A signed-in player or guest, per browser | Once a day at 9 AM, 1 PM or 7 PM on their own clock |
| In-app inbox | Members who finished a daily in the past week | One note for today’s puzzle, gone once they play |

The iOS app schedules its own local notifications and does not use any of this.

If nobody has opened a day’s puzzle yet, the first reminder for that day stores it, just as opening the
page would, so a quiet morning still gets its reminders. This never calls AI
(`src/lib/notifications/puzzle-to-announce.ts`).

## When a player stops playing

The daily email and the browser notification slow down together (`src/lib/notifications/pace.ts`):

| Days since they last finished a daily | Reminders |
| --- | --- |
| 1 to 6 | Every day |
| 7, 14, 21 … 49 | Once a week, and the message says so |
| 56 | The last one, and the message says so |
| Later | None |

Finishing any daily, or changing the reminder in Settings, starts the count again. Someone who never
played counts from the day they set the reminder up. A reader without an account keeps the daily
email, because nothing shows whether they still play. The recap is a newsletter and the streak
reminder needs a live streak, so neither slows down.

Daily messages to people who have left are worse than none: [Google asks bulk senders][gmail] to keep
reported spam under 0.1%, and [Chrome takes the notification permission away][chrome] from sites that
send a lot to people who rarely visit.

[gmail]: https://support.google.com/a/answer/14229414
[chrome]: https://blog.google/chromium/automatic-notification-permission/

## Email

Each address has one choice, stored as `emailPreference` on `emailSubscriptions`. The titles, notes
and send hours live in `src/lib/notifications/email-preference.ts`; the cron table in
`src/server/scheduled.ts` must match, and a test checks that it does.

| Choice | Email | UTC hour |
| --- | --- | --- |
| `daily` (default) | Today’s puzzle, skipped if they already played | 16:00 |
| `recap` | Yesterday’s solution, once per post | 08:00 |
| `streak` | Streak reminder, only for a live streak of 3+ days not yet played today | 20:00 |

Every scheduled send goes through `deliverEmails`, which claims the reader’s day in MongoDB before
calling Resend. A retry, an overlapping run or a changed choice cannot send a second email that day.
A send that fails after the claim is not retried until the next day.

Rules worth keeping:

- Only an address’s own reader can turn a subscription back on or change it. Everyone gets the same
  reply, so the endpoint does not reveal who is subscribed.
- Guest accounts have a made-up `@guest.rebuzzle.local` address. It is never subscribed or mailed.
- Addresses stay out of logs and cron responses. Failures log the kind of error only.
- Opening an unsubscribe link asks first, because mail scanners open links. See
  [Email links](EMAIL_LINKS_VERIFICATION.md).
- Creating an account links an existing subscription but never re-enables one that was turned off.

`POST /api/blog/send-notification` lets an admin announce one post to `recap` readers. Publishing a
post does not send email by itself.

## Browser notifications

`src/components/BrowserReminder.tsx` asks for permission only when the player presses “Turn on”. The
server keeps the browser’s subscription in `pushSubscriptions` with its hour, time zone and next send
time, and an hourly job sends what is due. The message carries only its kind, such as
`{"kind":"daily"}`; the text lives in `public/sw.js`, so a push can never contain a puzzle or its
answer. The service worker does not handle page requests or cache anything.

On iPhone and iPad, Safari supports this only after the site is added to the Home Screen. Settings
explains that when it applies.

## Setup

| Variable | Needed for |
| --- | --- |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Email |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_EMAIL` | Browser notifications |
| `CRON_SECRET`, `REBUZZLE_CRON_ENABLED=true` | Scheduled sends |

Create VAPID keys with `pnpm generate:vapid`. `VAPID_EMAIL` must be a `mailto:` or `https:` address.
Changing the key pair turns every browser reminder off until its player turns it on again. Without the
keys, Settings leaves the browser option out.

With no Resend key, development logs the message instead of sending it.

After deploying, run `pnpm db:create-indexes` once so the hourly job can find due reminders by index.

## Collections

- `emailSubscriptions`: `email`, `userId`, `enabled`, `emailPreference`, `lastNotificationDay`,
  `lastRecapSlug`
- `pushSubscriptions`: `endpoint`, keys, `userId`, `hour`, `timeZone`, `nextReminderAt`
- `inAppNotifications`: `userId`, `type`, `title`, `message`, `link`, `read`
- `blogEmailDeliveries`: `slug`, `sentAt`

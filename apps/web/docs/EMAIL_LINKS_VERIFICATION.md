# Email links

The emails are in `apps/web/emails/` and `src/lib/notifications/email-service.ts` sends them. Links
start with `NEXT_PUBLIC_APP_URL`. `email-service.test.ts` checks the unsubscribe links in every email.

| Link | Where it appears |
| --- | --- |
| `/` | Header, footer and every “Play today’s puzzle” button |
| `/settings` | Footer |
| `/settings#reminders` | Both welcome emails |
| `/blog/{slug}` | Yesterday’s solution |
| `/reset-password?token=…` | Password reset |
| `/forgot-password` | Password changed |
| `/privacy`, `/terms` | Footer |
| `/unsubscribe?email=…` | Footer of every email a reader can turn off |

## Unsubscribing

1. The footer link opens `/unsubscribe?email=…`. The page asks first and changes nothing by itself,
   because mail scanners open links too.
2. “Turn off emails” posts a form to `/api/notifications/email/unsubscribe?email=…` and returns to the
   page. It works without JavaScript.
3. The same address is in the `List-Unsubscribe` header, so mail apps can show their own button
   (RFC 8058). They get a plain answer instead of a redirect. Opening it leads to the same page.

Account mail (password reset and password changed) has no unsubscribe link.

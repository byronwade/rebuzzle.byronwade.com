# Production release

The deployment procedure is maintained in [the web README](../README.md#cloudflare-workers-release). The application targets Cloudflare Workers through Vite and TanStack Start.

The live Vercel site and DNS remain under the lead's control. Building this branch does not deploy it. Provision secrets and verify integrations in staging before approving a domain cutover. Keep Worker cron dispatch disabled until the lead retires the previous scheduler.

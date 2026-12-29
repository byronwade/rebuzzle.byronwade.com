# Rebuzzle

A daily visual word puzzle, a shared puzzle engine, and a library of player-made boards. Players get one daily challenge, progressive hints, streaks, achievements, and an archive. Studio turns a creator’s idea into a reviewed community puzzle.

**Web stack:** React 19 · TanStack Start · Vite 8 · Tailwind CSS 4 · Cloudflare Workers · MongoDB.

The production domain is `rebuzzle.byronwade.com`. This branch prepares the Worker application. Publishing code does not cut over the live Vercel site or change DNS.

## Repository map

| Workspace | Responsibility |
| --- | --- |
| [`apps/web`](apps/web/README.md) | SSR web app, REST API, auth, AI orchestration, email and push |
| `apps/ios` | Native Swift client and StoreKit integration |
| `apps/mobile` | Mobile client workspace |
| `apps/desktop` | Electron/Vite desktop client |
| `packages/game-logic` | Shared answer matching, scoring, achievements and puzzle display |
| `packages/config` | Shared types, constants, configuration and theme tokens |
| `packages/ui` | Shared UI primitives |
| `docs` | Product decisions, artwork and implementation notes |

## Request architecture

```text
Browser / native client
  ├─ TanStack Router → route loader → Start server function → MongoDB
  ├─ REST /api/* → Start server route → existing application services
  └─ /assets/* → Cloudflare static assets

Worker scheduled event → authenticated internal cron route
AI services → AI Gateway → reviewed puzzle candidate → MongoDB
Blog publication PR → content/blog-posts/**/*.json → Vite bundle → blog pages
```

`apps/web/src/routes` owns URLs, methods, loaders and page metadata. `src/pages` holds page views. `src/server` owns request-scoped database state, server entry points and API implementations. `src/lib`, `src/db` and `src/ai` retain the domain services. Server-only work crosses an explicit Start server-function or server-route boundary.

The [migration inventory](apps/web/migration-routes.json) records **31 page URLs, 123 existing HTTP route modules and 171 method exports**, including the feed and Apple association endpoint. The REST subset is 121 modules and 169 methods. Robots, sitemap and two Open Graph endpoints are also explicit server routes.

## Puzzle engine

The shared engine normalizes answers, scores attempts and applies achievement rules across clients. The server enforces daily locks and revoked sessions. Active answers stay on the server until the player earns a solution response.

The AI pipeline composes visual boards, checks uniqueness and answer readings, grades playability, and queues candidates for review. Publication retains its evidence gates. Worker image paths use resvg WebAssembly and a JavaScript PNG codec. Local benchmark and training scripts remain available. They can invoke paid providers and are separate from default verification.

## Local development

Use Node **24.x** and the pinned **pnpm 9.15.0**. Start from the repository root:

```sh
corepack enable
pnpm install --frozen-lockfile
cp apps/web/.dev.vars.example apps/web/.dev.vars
pnpm dev:web
```

The Vite development server runs SSR in the local Workers runtime. Use the URL printed by Vite. A development MongoDB URI and a strong `AUTH_SECRET` enable account and game flows. Public informational pages and bundled blog content render without provider credentials. `/api/health` reports 503 until required services are configured.

Keep local secrets in ignored `.dev.vars` files and production credentials in Worker secrets. Only the public application URL is compiled into browser code. See the [web environment table](apps/web/README.md#environment).

## Commands

| Root command | Purpose |
| --- | --- |
| `pnpm dev:web` | Start the web app in the local Workers runtime |
| `pnpm build:web` | Build browser assets and the Worker bundle |
| `pnpm lint:web` | Check web source with Biome |
| `pnpm --filter @rebuzzle/web typecheck` | Check web, route and server types |
| `pnpm --filter @rebuzzle/web test --runInBand` | Run the existing unit suite serially |
| `pnpm --filter @rebuzzle/game-logic typecheck` | Check the shared puzzle engine |
| `pnpm --filter @rebuzzle/config typecheck` | Check shared configuration |
| `pnpm --filter @rebuzzle/ui typecheck` | Check shared UI types |
| `pnpm --filter @rebuzzle/web preview` | Preview the built Worker locally |
| `pnpm --filter @rebuzzle/web test:e2e` | Run browser tests locally or against `PLAYWRIGHT_BASE_URL` |

Root `dev`, `lint`, `test` and `typecheck` use Turbo across workspaces that expose those scripts. Root `build` builds the web app only, because Cloudflare runs it for every push. Prefer a scoped command when changing one application.

## Release contract

1. Preserve the route inventory and existing JSON content.
2. Pass web and shared-package type checks, lint and unit tests.
3. Build the Worker and smoke-test public pages, auth, JSON endpoints and assets locally.
4. Verify database connectivity, secrets, scheduled jobs and providers in the intended staging environment.
5. Let the lead approve publication and a separate DNS cutover. Keep the existing production site available until verification is complete.

`build` never deploys. Cloudflare's Git connection does: a push to `main` uploads the Worker, and a push to another branch creates a preview. Neither changes DNS. The [web release guide](apps/web/README.md#cloudflare-workers-release) describes artifacts, secrets, schedules and rollback boundaries.

## Contributing

Use a dedicated branch and one writer per worktree. Preserve unrelated edits. Keep secrets out of page modules, logs and fixtures. Add regression coverage for changes to daily locks, auth, answer visibility, publication gates or external HTTP contracts. A passing local suite does not establish production database connectivity, notification delivery, or live AI output quality.

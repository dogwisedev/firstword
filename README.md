# Firstword

Email and SMS sequences for HubSpot and Quo. Next.js on Vercel, Neon Postgres,
Upstash Redis and QStash.

## Layout

- `app/` — Next.js pages and API routes
- `db/` — Drizzle schema and migrations
- `lib/core/` — database, Redis, encryption, limits, tenant context
- `lib/auth/` — sign-up, login, sessions, workspaces (Better Auth)
- `lib/email/` — the product's own emails (Resend)
- `lib/integrations/` — HubSpot and Gmail (Quo next): OAuth, encrypted tokens, API calls
- `lib/sequences/` — sequence rules (validation, readiness) and storage
- `lib/engine/` — the sending engine: 5-minute dispatch (Vercel Cron → QStash, one job per workspace), triggers, reply checks, sending, tracking and unsubscribes
- `lib/reports/` — numbers for Reports and Activity, from messages and the event log
- `lib/designs/` — marketing email designs: storage, HTML cleaning, plain-text version, spam check
- `app/builder/` — the full-screen design builder (GrapesJS, bundled)
- `components/` — shared React components; `components/editor/` is the sequence editor

## Setup

1. Vercel Pro project linked to this repo; add Neon and Upstash Redis from Vercel → Storage.
2. `npm run gen-key`, then paste the output into Vercel env (separate values for Production and Preview).
3. Locally:

```
npm install
vercel env pull .env
npm run db:migrate
npm test
npm run dev        # then open http://localhost:3000/api/health
```

`/api/health` returns `ok` for each piece once its account and env vars are in place.

Run one workspace's engine by hand: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" -H 'Content-Type: application/json' -d '{"tenantId":"…"}' https://app.firstword.io/api/jobs/tenant-run`

## Rules

- A workspace is a Better Auth organization, and its id is the tenant id.
- Roles: owner (one), admin, member. Members build drafts and send from their own Gmail; owners and admins turn sequences on and manage connections, settings and people.
- Pages call `requireWorkspace()`; API routes wrap handlers in `withWorkspace()`.
- Every customer table has `tenant_id`; every Redis key goes through `tenantKey()`.
- Customer configuration comes from the database via `ctx`, never from `process.env`.
- Tokens are stored only through `encrypt()`, with `${tenantId}:${connectionId}` as context.
- Sequence state lives in `enrollments`. HubSpot is read for CRM data and written to for the timeline.

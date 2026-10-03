# Firstword

Email and SMS sequences for HubSpot and Quo. Next.js on Vercel, Neon Postgres,
Upstash Redis and QStash.

## Layout

- `app/` — Next.js pages and API routes
- `db/` — Drizzle schema and migrations
- `lib/core/` — database, Redis, encryption, limits, tenant context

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

## Rules

- Every customer table has `tenant_id`; every Redis key goes through `tenantKey()`.
- Customer configuration comes from the database via `ctx`, never from `process.env`.
- Tokens are stored only through `encrypt()`, with `${tenantId}:${connectionId}` as context.
- Sequence state lives in `enrollments`. HubSpot is read for CRM data and written to for the timeline.

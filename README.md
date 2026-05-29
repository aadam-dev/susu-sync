# SusuSync

SusuSync is a hybrid-payment ROSCA mobile platform that manages group contributions, payout schedules, and gamified payment reliability.

## Monorepo layout

- `apps/mobile`: React Native mobile app (Expo).
- `apps/api`: Fastify TypeScript backend API.
- `packages/contracts`: Shared validation and API contracts.
- `packages/db`: Prisma schema and DB client package.
- `infra`: Local infrastructure bootstrap and deployment notes.
- `docs`: Architecture, flows, API, security, operations, and release docs.

## Quick start

1. Copy `.env.example` to `.env`.
2. Run `npm install`.
3. Start local dependencies with `docker compose -f infra/docker-compose.yml up -d`.
4. Generate Prisma client:
   - `npm run -w @sususync/db prisma:generate`
5. Apply migrations:
   - `npm run -w @sususync/db prisma:migrate:dev -- --name init_sususync_core`
6. Start services:
   - API: `npm run -w @sususync/api dev`
   - Notifications worker: `npm run -w @sususync/api dev:worker`
   - Mobile: `cd apps/mobile && npx expo start` (set `EXPO_PUBLIC_API_URL` to your LAN IP for physical devices)

Paystack sandbox webhooks require a public URL in development (e.g. `ngrok http 4000` → `/payments/webhooks/paystack`).

## Security notes

- Do not store or log telco payment PINs.
- Use HTTPS/TLS for all API and webhook traffic.
- Use webhook signature verification in production before processing payment events.

## Deployment gate

Run the production readiness gate before any release:

- `npm run predeploy:checklist`

The checklist validates:

- required production environment variables
- Prisma schema validity and migration status
- workspace type safety
- API webhook security tests

## Run locally (full stack)

```bash
# 1. Start Postgres + Redis
docker compose -f infra/docker-compose.yml up -d

# 2. Copy env and set Paystack sandbox keys, FCM, Arkesel/Twilio
cp .env.example .env

# 3. Migrate DB and generate client
npm run -w @sususync/db prisma:generate
npm run -w @sususync/db prisma:migrate:status  # apply migrations in your environment

# 4. API + notification worker
npm run -w @sususync/api dev
npm run -w @sususync/api dev:worker

# 5. Mobile (Expo) — set EXPO_PUBLIC_API_URL to your machine IP for device testing
cd apps/mobile && npx expo start
```

Paystack webhooks need a public URL in dev (e.g. `ngrok http 4000` → set Paystack webhook to `/payments/webhooks/paystack`).

## Documentation

- [docs/README.md](docs/README.md) — public documentation index
- Architecture, API, domain flows, data model, and mobile UX guides (public)
- **Internal only (local, not on GitHub):** training manuals, production setup, release checklist — [`docs/private/`](docs/private/)

## Security

- Never commit `.env` or real API keys
- Run `npm run check:repo-safe` before pushing
- Report vulnerabilities per [SECURITY.md](SECURITY.md)

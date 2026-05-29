# SusuSync API

Fastify + TypeScript backend for SusuSync.

## Core endpoints

### Auth & profile
- `POST /auth/request-otp` — SMS OTP (Arkesel / Twilio)
- `POST /auth/verify-otp`
- `POST /auth/set-pin`
- `POST /auth/verify-pin` — returns `pinStepUpToken`
- `POST /auth/biometric/enable` | `POST /auth/biometric/disable`
- `GET /users/me` | `PATCH /users/me` (profile + MoMo wallet)
- `POST /users/me/devices` — FCM token

### KYC
- `POST /kyc/upload-id`
- `GET /kyc/status`

### Groups
- `GET /groups` | `POST /groups`
- `POST /groups/:id/invite` | `POST /groups/join/:token`
- `GET /groups/:id/members` | `GET /groups/:id/rotation`
- `POST /groups/:id/rotation/randomize` | `POST /groups/:id/rotation/manual`
- `GET /groups/:id/cycles/current` | `GET /groups/:id/ledger`

### Payments & payouts
- `POST /payments/quote`
- `POST /payments/initiate` — Paystack MoMo charge
- `GET /payments/:reference/status` — poll + reconcile
- `POST /payments/webhooks/paystack` — charge + transfer events
- `POST /payments/webhooks/hubtel`
- `POST /payments/reconcile/stale` (internal)

### Stats & compliance
- `GET /users/:id/score` | `GET /users/:id/badges`
- `POST /compliance/consent`
- `GET /compliance/aml/flags` | `POST /compliance/aml/flags/:id/review` (internal)

### Ops
- `GET /health` | `GET /health/readiness` | `GET /metrics`
- `POST /internal/notifications/dispatch` (internal)

## Headers

| Header | Used on |
|--------|---------|
| `Authorization: Bearer <jwt>` | User routes |
| `x-idempotency-key` | `POST /payments/initiate` |
| `x-pin-step-up` | `POST /payments/initiate` (from verify-pin) |
| `x-internal-token` | Internal routes |

## Development

```bash
npm run -w @sususync/api dev          # API on :4000
npm run -w @sususync/api dev:worker  # notification worker
npm run -w @sususync/api test
```

Requires `PAYSTACK_SECRET_KEY` for real charges; webhooks need a public URL in dev.

**Production setup (internal):** [docs/private/production-setup-guide.md](../../docs/private/production-setup-guide.md) — not in public repo; see [docs/private/README.md](../../docs/private/README.md).

## Architecture

See [docs/architecture.md](../../docs/architecture.md) and [docs/api-reference.md](../../docs/api-reference.md).

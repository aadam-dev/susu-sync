# API Reference (v1)

Base server implementation: `apps/api/src/server.ts`.

## Auth

- `POST /auth/request-otp`
- `POST /auth/verify-otp`
- `POST /auth/set-pin`
- `POST /auth/verify-pin` (returns `pinStepUpToken` for payments)
- `POST /auth/biometric/enable`
- `POST /auth/biometric/disable`
- `GET /users/me`
- `PATCH /users/me` (profile + MoMo wallet)
- `POST /users/me/devices` (FCM push token)

## KYC

- `POST /kyc/upload-id`
- `GET /kyc/status`

## Groups

- `GET /groups`
- `POST /groups`
- `POST /groups/:id/invite`
- `POST /groups/join/:token`
- `GET /groups/:id/members`
- `GET /groups/:id/rotation`
- `POST /groups/:id/rotation/randomize`
- `POST /groups/:id/rotation/manual`
- `GET /groups/:id/cycles/current`
- `GET /groups/:id/ledger`

## Payments

- `POST /payments/quote`
- `POST /payments/initiate` (requires `x-idempotency-key` and `x-pin-step-up`)
- `GET /payments/:reference/status`
- `POST /payments/webhooks/paystack`
- `POST /payments/webhooks/hubtel`
- `POST /payments/reconcile/stale` (internal)

## User stats

- `GET /users/:id/score`
- `GET /users/:id/badges`

## Compliance and internal operations

- `POST /compliance/consent`
- `GET /compliance/aml/flags` (internal)
- `POST /compliance/aml/flags/:id/review` (internal)
- `POST /internal/notifications/dispatch` (internal)

## Health and metrics

- `GET /health`
- `GET /health/readiness`
- `GET /health/flags` (internal)
- `GET /metrics`

## Auth and headers

- End-user auth: `Authorization: Bearer <token>`
- Internal routes: `x-internal-token: <INTERNAL_API_TOKEN>`
- Payment initiation: `x-idempotency-key: <unique-key>`, `x-pin-step-up: <token-from-verify-pin>`

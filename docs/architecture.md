# Architecture Overview

SusuSync is a hybrid-payment ROSCA platform. It orchestrates payment movement from payer to beneficiary through licensed PSP rails (Paystack). Funds pass through the platform Paystack balance briefly under a **collect-then-transfer** model until a cycle is fully funded, then payout goes to the beneficiary's mobile money wallet.

## Core stack

- Mobile: React Native (Expo) in `apps/mobile`
- API: Fastify + TypeScript in `apps/api`
- Database: PostgreSQL + Prisma in `packages/db`
- Contracts: Zod schemas in `packages/contracts`

## Payout flow (collect-then-transfer)

1. Payer initiates MoMo charge via Paystack (`POST /payments/initiate`) for contribution + platform fee.
2. Paystack `charge.success` webhook marks the transaction successful and updates the visual ledger.
3. When every group member has paid for the cycle, the API triggers a Paystack Transfer to the beneficiary's MoMo wallet (Transfer Recipient created from their saved `momoNumber`).
4. `transfer.success` webhook marks the cycle payout complete and notifies the beneficiary.

## Runtime flow

```mermaid
flowchart LR
  mobile[MobileApp] --> api[FastifyAPI]
  api --> db[PostgreSQL]
  api --> psp[PaystackOrHubtel]
  psp --> webhook[WebhookEndpoints]
  webhook --> ledger[TransactionAndLedgerState]
  ledger --> notify[NotificationJobs]
  notify --> mobile
```

## Trust boundary highlights

- Client trust boundary:
  - Mobile only holds auth tokens and user session metadata.
  - No telco payment PIN storage or logging.
- Server trust boundary:
  - All state transitions are persisted and auditable.
  - Webhooks are signature-validated before state mutation.
- PSP trust boundary:
  - Payment finality is driven by webhook callbacks and reconciliation controls.

## Key backend modules

| Module | Path | Role |
|--------|------|------|
| API server | `apps/api/src/server.ts` | Routes, auth, groups, webhooks |
| Paystack client | `apps/api/src/providers/paystack.ts` | Charge, verify, recipient, transfer |
| Payments service | `apps/api/src/services/payments.ts` | Initiate + reconcile |
| Payouts service | `apps/api/src/services/payouts.ts` | Cycle-funded beneficiary transfer |
| Webhooks service | `apps/api/src/services/webhooks.ts` | Charge + transfer event processing |
| Notifications | `apps/api/src/providers/notifications/` | SMS + FCM |
| Worker | `apps/api/src/workers/notificationWorker.ts` | Job dispatch loop |
| Mobile | `apps/mobile/` | Expo React Native (iOS + Android) |

## Design principles

- Idempotent money operations (payment attempts, webhook events).
- Webhook signature and amount validation before ledger updates.
- PIN step-up before payment initiation.
- Sanitized user objects in all API responses.
- Strong relational constraints for schedule and payment correctness.
- Explicit internal route protection for operational endpoints.
- Production gate before deploy (`npm run predeploy:checklist`).

## Analyst documentation

Non-technical analyst overview (internal, local only): [private/platform-overview-for-analysts.md](./private/platform-overview-for-analysts.md).

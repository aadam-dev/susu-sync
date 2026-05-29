# Data Model

Primary schema: [packages/db/prisma/schema.prisma](../packages/db/prisma/schema.prisma).

Latest migration for payouts/wallets: `20260320120000_paystack_payouts_and_wallets`.

## Core entities

| Entity | Purpose |
|--------|---------|
| `users` | Identity (phone), profile, KYC status, reliability score, PIN hash, MoMo wallet, cached Paystack recipient code |
| `groups` | Admin, contribution amount, frequency, status |
| `group_members` | Membership and payout order slot |
| `cycles` | Due date, beneficiary, completion, **payout status**, `fundedAt` |
| `transactions` | Payer contribution, fee, gateway reference, Paystack metadata, status |
| `payouts` | Beneficiary transfer record (amount, transfer reference, status) |
| `user_badges` | Gamification awards |

## User payment fields

- `momo_number`, `momo_network` (`mtn` | `vodafone` | `airteltigo`) — payout destination
- `paystack_recipient_code` — cached Paystack Transfer Recipient
- `pin_hash`, `pin_attempts`, `pin_locked_until` — PIN security

## Transaction Paystack fields

- `authorization_url`, `paystack_access_code`, `channel`, `metadata` (JSON)

## Operational entities

| Entity | Purpose |
|--------|---------|
| `payment_attempts` | Idempotency key and retry trace |
| `webhook_events` | Deduped inbound PSP events |
| `notification_jobs` | Scheduled push/SMS delivery (FK to `users`) |
| `device_tokens` | FCM push tokens per user/device |
| `otp_challenges` | Hashed OTP with expiry and attempts |

## Compliance entities

- `kyc_verifications`, `aml_flags`, `user_consents`, `audit_logs`

## Enums (payment-related)

- `PayoutStatus`: `pending`, `processing`, `paid`, `failed`
- `NotificationType`: includes `payout_sent`, `payout_failed`
- `MomoNetwork`: `mtn`, `vodafone`, `airteltigo`

## Critical constraints

- Unique group member: `(group_id, user_id)`
- Unique payout slot: `(group_id, payout_order)`
- Unique cycle per group: `(group_id, cycle_number)`
- Unique transaction reference: `(provider, gateway_reference)`
- Unique payout per cycle: `cycle_id` on `payouts`
- Partial unique (SQL migration): one **successful** payment per `(cycle_id, payer_id)`

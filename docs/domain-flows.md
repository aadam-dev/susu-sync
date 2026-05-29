# Domain Flows

## 1) Authentication and onboarding

1. Client requests OTP (`POST /auth/request-otp`). In production, OTP is sent via SMS (Arkesel primary, Twilio fallback).
2. Server stores OTP challenge hash, expiry, and attempt count in `otp_challenges`.
3. Client verifies OTP (`POST /auth/verify-otp`). Server returns JWT and a **sanitized** user profile (no `pinHash`).
4. User completes profile and MoMo wallet (`PATCH /users/me`).
5. User sets 4-digit PIN (`POST /auth/set-pin`).
6. User may enable biometrics (`POST /auth/biometric/enable`) for on-device unlock only.
7. Before any payment, user verifies PIN (`POST /auth/verify-pin`) and receives a short-lived `pinStepUpToken` used as header `x-pin-step-up`.

## 2) Group lifecycle

1. Admin creates group (`POST /groups`) with name, contribution amount, frequency, start date, and optional member IDs.
2. Server creates members, payout order, cycles (one per member), and T-3 / T-1 / T-0 reminder jobs.
3. Admin generates invite link (`POST /groups/:id/invite`) — JWT signed, 7-day expiry.
4. Invitee joins (`POST /groups/join/:token`) with tiered KYC enforcement when contribution > GHS 500.
5. Admin can randomize or manually set beneficiary rotation per cycle.

## 3) Visual ledger

1. Client fetches current cycle (`GET /groups/:id/cycles/current`) and ledger (`GET /groups/:id/ledger`).
2. Ledger status colours:
   - **Gray**: future / not yet due
   - **Yellow**: due within 24 hours
   - **Red**: overdue
   - **Green**: paid (successful transaction for this cycle)
3. Current beneficiary is highlighted; funding progress = count of green members / total members.

## 4) Hybrid payment and payout flow

1. Client requests quote (`POST /payments/quote`) — contribution + service fee (1%, min GHS 2).
2. Client verifies PIN and initiates payment (`POST /payments/initiate`) with `x-idempotency-key` and `x-pin-step-up`.
3. API calls Paystack MoMo charge; stores transaction in `initiated` state with gateway reference.
4. Member approves MoMo prompt on their phone.
5. Paystack `charge.success` webhook arrives; signature verified (HMAC-SHA512); amount checked against expected total in pesewas.
6. Transaction marked `success`; reliability score and badges updated; group notified.
7. When **all members** have paid for the cycle:
   - `fundedAt` set on cycle
   - Beneficiary Paystack Transfer Recipient created from saved MoMo wallet if needed
   - Paystack Transfer initiated for pot amount (contribution × member count)
8. Paystack `transfer.success` webhook marks payout `paid`, cycle completed, beneficiary notified.

## 5) Gamification and reminders

- Reliability score starts at **50**.
- On-time payment: **+5**; late payment: **-10**.
- **Early Bird** badge: 3 consecutive early payments.
- **Susu Saver** badge: 12 lifetime successful payments.
- Reminder jobs: T-3, T-1, T-0 (push; SMS for OTP and optional fallback).
- **payment_received**, **payout_sent**, **payout_failed** notification types.

## 6) Reconciliation

- Internal endpoint `POST /payments/reconcile/stale` verifies stuck `initiated` transactions via Paystack Transaction Verify API (not blind timeout).
- Stuck `processing` payouts are reported for ops follow-up.

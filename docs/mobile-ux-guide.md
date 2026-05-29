# Mobile UX Guide

Primary source: [apps/mobile](../apps/mobile).

## UX principles

- **Trust-first**: show payment state, beneficiary, and funding progress clearly.
- **Action clarity**: one primary CTA per screen; PIN gate before money movement.
- **Ghana-first**: GHS formatting, MoMo networks (MTN, Vodafone, AirtelTigo), +233 phone entry.

## Navigation structure

```
Auth stack (first launch)
  Phone → OTP → Profile/MoMo → PIN → Biometric (optional)

App (authenticated)
  Tab: Groups | Create | Profile
  Stack: Ledger → Payment → Success
         Invite, Join, KYC, Settings, PIN Lock (modal)
```

## Screen roles

| Screen | Purpose |
|--------|---------|
| Phone entry | Ghana phone number, request OTP |
| OTP | 6-digit input, verify |
| Profile setup | Name, email, MoMo number + network |
| PIN setup / lock | 4-digit PIN; required before pay |
| Home (Groups) | List groups, pull-to-refresh, join link |
| Create group | Name, amount, weekly/monthly frequency |
| Visual ledger | Status grid, progress bar, pay + invite |
| Payment | Fee breakdown, MoMo method, Paystack flow + polling |
| Payment success | Confirmation with reference |
| Profile | Reliability score, badges, KYC, settings |
| Invite | Generate and share invite URL |
| Join | Paste or deep-link token |
| KYC upload | ID metadata + document URL |
| Settings | Sign out |

## Design system

Location: `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/components/`.

| Token | Value / usage |
|-------|----------------|
| Hero background | Deep indigo `#1e1b4b` |
| Accent | Ghana gold `#f59e0b` / `#d97706` |
| Page background | `#f8fafc` |
| Primary action | Blue `#2563eb` |
| Pay / money | Teal `#0d9488` |

**Components**: `Screen`, `Button`, `Card`, `TextField`, `OtpInput`, `MoneyText`, `EmptyState`.

**Status colours** (ledger):

- Green = paid
- Yellow = due soon
- Red = overdue
- Gray = not yet due

## Payment UX

1. User must unlock with PIN (or biometrics → PIN verify).
2. Initiate returns MoMo prompt message; optional Paystack `authorization_url` opened in browser.
3. App polls `GET /payments/:reference/status` until success or failure.
4. Haptic success feedback on completion.

## Build and run

- Dev: `npx expo start` with `EXPO_PUBLIC_API_URL` pointing to API (use LAN IP on device).
- Production: EAS profiles in [apps/mobile/eas.json](../apps/mobile/eas.json).
- Bundle IDs: `com.sususync.app` (iOS + Android).

## Backlog

- Dark mode token variants
- Skeleton loaders on ledger and home
- Resend OTP countdown timer UI
- In-app document upload for KYC (vs URL paste)

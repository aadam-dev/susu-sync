# Private documentation (local only)

This folder holds **internal** SusuSync manuals — training materials, analyst overviews, production setup, release checklists, and runbooks. These files are **gitignored** and are **not** pushed to the public GitHub repository.

## Why this exists

The open-source repo at [github.com/aadam-dev/susu-sync](https://github.com/aadam-dev/susu-sync) is public. Operational detail (provider setup, compliance review notes, go-live checklists) stays on your machine or in a private team store.

## Expected files (maintain locally)

Copy from team backup or recreate from [MANIFEST.example.md](./MANIFEST.example.md):

| File | Purpose |
|------|---------|
| `platform-overview-for-analysts.md` | Business / policy / compliance review |
| `production-setup-guide.md` | Paystack, webhooks, SMS, FCM, go-live steps |
| `release-checklist.md` | Pre-production release gate |
| `security-and-compliance.md` | Controls, secrets inventory, compliance |
| `operations-and-runbooks.md` | Monitoring, reconciliation, daily ops |
| `runbooks/psp-outage.md` | Payment provider outage response |

## New team member setup

1. Clone the public repo.
2. Obtain the `docs/private/` bundle from your team lead (secure share — not email in plain text).
3. Place files in this directory matching the table above.
4. Copy `.env.example` → `.env` and fill secrets locally (never commit `.env`).

## Do not commit

- Real API keys, webhook secrets, or `.env` files
- KYC sample documents or user data exports
- Unredacted compliance or pilot cohort lists

Run before any push:

```bash
npm run check:repo-safe
```

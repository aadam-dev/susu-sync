# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| 1.x     | Yes       |

## Reporting a vulnerability

**Do not** open a public GitHub issue for security vulnerabilities.

Email the maintainers with:

- Description of the issue
- Steps to reproduce
- Impact assessment (data exposure, payment integrity, auth bypass, etc.)

We aim to acknowledge reports within **72 hours** and provide a remediation timeline for confirmed issues.

## Safe development practices

- Never commit `.env`, API keys, webhook secrets, or Firebase/Twilio credentials.
- Use `.env.example` as the only env template in git.
- Internal training, testing, and production manuals live in `docs/private/` (gitignored) — not in the public repo.
- Run `npm run check:repo-safe` before pushing.
- Production secrets belong in your host secret manager (Vercel, AWS, etc.), not in source control.

## Scope

In scope: SusuSync API, mobile app, webhook handling, authentication, payment orchestration, and data stored by the platform.

Out of scope: Third-party PSP dashboards (Paystack, Hubtel), SMS providers, and Firebase infrastructure unless the issue is introduced by SusuSync integration code.

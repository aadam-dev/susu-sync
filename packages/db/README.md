# Database package

This package contains the Prisma schema, generated client exports, and SQL migrations.

## Commands

- `npm run -w @sususync/db prisma:generate`
- `npm run -w @sususync/db prisma:migrate:dev -- --name <descriptive_name>`
- `npm run -w @sususync/db prisma:migrate:deploy`

## Migration hygiene

- Review generated SQL before applying migrations.
- Use descriptive migration names.
- Avoid irreversible destructive changes without rollback planning.
- Run migration diff checks in CI before production deploys.

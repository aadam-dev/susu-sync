-- Paystack payouts, MoMo wallets, device tokens, notification types

CREATE TYPE "MomoNetwork" AS ENUM ('mtn', 'vodafone', 'airteltigo');
CREATE TYPE "PayoutStatus" AS ENUM ('pending', 'processing', 'paid', 'failed');
CREATE TYPE "DevicePlatform" AS ENUM ('ios', 'android');

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'payout_sent';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'payout_failed';

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "momo_number" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "momo_network" "MomoNetwork";
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "paystack_recipient_code" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pin_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pin_locked_until" TIMESTAMP;

ALTER TABLE "cycles" ADD COLUMN IF NOT EXISTS "payout_status" "PayoutStatus" NOT NULL DEFAULT 'pending';
ALTER TABLE "cycles" ADD COLUMN IF NOT EXISTS "funded_at" TIMESTAMP;

ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "authorization_url" TEXT;
ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "paystack_access_code" TEXT;
ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "channel" TEXT;
ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "metadata" JSONB;

CREATE TABLE IF NOT EXISTS "payouts" (
  "id" TEXT PRIMARY KEY,
  "cycle_id" TEXT NOT NULL UNIQUE REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "beneficiary_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(12,2) NOT NULL,
  "provider" "PaymentProvider" NOT NULL,
  "transfer_code" TEXT,
  "transfer_reference" TEXT NOT NULL UNIQUE,
  "status" "PayoutStatus" NOT NULL DEFAULT 'pending',
  "failure_reason" TEXT,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "payouts_beneficiary_id_status_idx" ON "payouts" ("beneficiary_id", "status");

CREATE TABLE IF NOT EXISTS "device_tokens" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "token" TEXT NOT NULL,
  "platform" "DevicePlatform" NOT NULL,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("user_id", "token")
);

CREATE INDEX IF NOT EXISTS "device_tokens_user_id_idx" ON "device_tokens" ("user_id");

ALTER TABLE "notification_jobs"
  ADD CONSTRAINT "notification_jobs_recipient_id_fkey"
  FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "cycles_beneficiary_id_idx" ON "cycles" ("beneficiary_id");
CREATE INDEX IF NOT EXISTS "payment_attempts_payer_id_idx" ON "payment_attempts" ("payer_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_successful_cycle_payment_per_payer"
  ON "transactions" ("cycle_id", "payer_id") WHERE "status" = 'success';

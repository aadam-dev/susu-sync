-- SusuSync core schema migration
-- Generated manually from packages/db/prisma/schema.prisma

CREATE TYPE "KycStatus" AS ENUM ('pending', 'verified', 'rejected');
CREATE TYPE "GroupFrequency" AS ENUM ('weekly', 'monthly');
CREATE TYPE "GroupStatus" AS ENUM ('active', 'completed', 'archived');
CREATE TYPE "TransactionStatus" AS ENUM ('initiated', 'success', 'failed');
CREATE TYPE "BadgeType" AS ENUM ('early_bird', 'susu_saver', 'anchor', 'saviour');
CREATE TYPE "PaymentProvider" AS ENUM ('paystack', 'hubtel');
CREATE TYPE "WebhookStatus" AS ENUM ('received', 'processed', 'failed');
CREATE TYPE "NotificationChannel" AS ENUM ('push', 'sms');
CREATE TYPE "NotificationType" AS ENUM ('reminder_t_minus_3', 'reminder_t_minus_1', 'reminder_t_minus_0', 'payment_received');
CREATE TYPE "NotificationStatus" AS ENUM ('pending', 'sent', 'failed');
CREATE TYPE "AmlReviewStatus" AS ENUM ('pending', 'reviewed', 'escalated');

CREATE TABLE "users" (
  "id" TEXT PRIMARY KEY,
  "phone_number" TEXT NOT NULL UNIQUE,
  "full_name" TEXT NOT NULL,
  "reliability_score" INTEGER NOT NULL DEFAULT 50,
  "kyc_status" "KycStatus" NOT NULL DEFAULT 'pending',
  "avatar_url" TEXT,
  "pin_hash" TEXT,
  "biometric_enabled" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "groups" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "admin_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "contribution_amount" DECIMAL(12,2) NOT NULL,
  "frequency" "GroupFrequency" NOT NULL,
  "start_date" TIMESTAMP NOT NULL,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" "GroupStatus" NOT NULL DEFAULT 'active'
);

CREATE TABLE "group_members" (
  "id" TEXT PRIMARY KEY,
  "group_id" TEXT NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "payout_order" INTEGER NOT NULL,
  "joined_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("group_id", "user_id"),
  UNIQUE ("group_id", "payout_order")
);

CREATE TABLE "cycles" (
  "id" TEXT PRIMARY KEY,
  "group_id" TEXT NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "cycle_number" INTEGER NOT NULL,
  "beneficiary_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "due_date" TIMESTAMP NOT NULL,
  "is_completed" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("group_id", "cycle_number")
);

CREATE TABLE "transactions" (
  "id" TEXT PRIMARY KEY,
  "cycle_id" TEXT NOT NULL REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "payer_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(12,2) NOT NULL,
  "fee_charged" DECIMAL(12,2) NOT NULL,
  "gateway_reference" TEXT NOT NULL,
  "status" "TransactionStatus" NOT NULL DEFAULT 'initiated',
  "provider" "PaymentProvider" NOT NULL,
  "paid_at" TIMESTAMP,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("provider", "gateway_reference")
);

CREATE TABLE "user_badges" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "badge_type" "BadgeType" NOT NULL,
  "awarded_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("user_id", "badge_type")
);

CREATE TABLE "payment_attempts" (
  "id" TEXT PRIMARY KEY,
  "group_id" TEXT NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "cycle_id" TEXT NOT NULL REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "transaction_id" TEXT REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "payer_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "provider" "PaymentProvider" NOT NULL,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "status" "TransactionStatus" NOT NULL DEFAULT 'initiated',
  "last_error" TEXT,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "otp_challenges" (
  "id" TEXT PRIMARY KEY,
  "phone_number" TEXT NOT NULL UNIQUE,
  "otp_hash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMP NOT NULL,
  "consumed_at" TIMESTAMP,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "webhook_events" (
  "id" TEXT PRIMARY KEY,
  "provider" "PaymentProvider" NOT NULL,
  "event_type" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "WebhookStatus" NOT NULL DEFAULT 'received',
  "received_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP,
  "error_message" TEXT,
  UNIQUE ("provider", "event_id")
);

CREATE TABLE "notification_jobs" (
  "id" TEXT PRIMARY KEY,
  "group_id" TEXT NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "cycle_id" TEXT REFERENCES "cycles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "recipient_id" TEXT NOT NULL,
  "channel" "NotificationChannel" NOT NULL,
  "type" "NotificationType" NOT NULL,
  "scheduled_for" TIMESTAMP NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'pending',
  "sent_at" TIMESTAMP,
  "metadata" JSONB
);

CREATE TABLE "kyc_verifications" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "id_type" TEXT NOT NULL,
  "id_number" TEXT NOT NULL,
  "document_url" TEXT NOT NULL,
  "status" "KycStatus" NOT NULL DEFAULT 'pending',
  "reviewed_by" TEXT,
  "reviewed_at" TIMESTAMP,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "aml_flags" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "transaction_id" TEXT NOT NULL REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "threshold" DECIMAL(12,2) NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "AmlReviewStatus" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMP
);

CREATE TABLE "user_consents" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "policy_version" TEXT NOT NULL,
  "accepted_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ip_address" TEXT
);

CREATE TABLE "audit_logs" (
  "id" TEXT PRIMARY KEY,
  "actor_user_id" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "event_type" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "idx_users_kyc_status" ON "users" ("kyc_status");
CREATE INDEX "idx_groups_admin" ON "groups" ("admin_id");
CREATE INDEX "idx_group_members_user" ON "group_members" ("user_id");
CREATE INDEX "idx_cycles_due_date" ON "cycles" ("due_date");
CREATE INDEX "idx_transactions_cycle_payer" ON "transactions" ("cycle_id", "payer_id");
CREATE UNIQUE INDEX "uniq_successful_cycle_payment_per_payer" ON "transactions" ("cycle_id", "payer_id") WHERE "status" = 'success';
CREATE INDEX "idx_webhooks_status_received" ON "webhook_events" ("status", "received_at");
CREATE INDEX "idx_notifications_recipient_status" ON "notification_jobs" ("recipient_id", "status", "scheduled_for");
CREATE INDEX "idx_kyc_user_status" ON "kyc_verifications" ("user_id", "status");
CREATE INDEX "idx_aml_status_created" ON "aml_flags" ("status", "created_at");
CREATE INDEX "idx_consents_user_accepted" ON "user_consents" ("user_id", "accepted_at");
CREATE INDEX "idx_audit_event_created" ON "audit_logs" ("event_type", "created_at");
CREATE INDEX "idx_otp_challenges_expires_at" ON "otp_challenges" ("expires_at");

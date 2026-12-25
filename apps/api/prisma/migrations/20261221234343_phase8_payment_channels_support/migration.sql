-- CreateEnum
CREATE TYPE "PaymentChannelType" AS ENUM ('store_iap', 'online_gateway', 'manual_transfer');

-- CreateEnum
CREATE TYPE "PaymentProviderCode" AS ENUM ('google_play', 'apple_iap', 'myfatoorah', 'tap', 'paymob', 'fawry', 'skipcash', 'instapay', 'vodafone_cash', 'bank_transfer', 'cliq', 'stc_pay', 'web_sandbox');

-- CreateEnum
CREATE TYPE "ManualPaymentStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- CreateEnum
CREATE TYPE "SupportTicketCategory" AS ENUM ('billing_activation', 'technical_issue', 'verification_help', 'safety_privacy', 'other');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('open', 'in_progress', 'waiting_user', 'resolved', 'closed');

-- CreateEnum
CREATE TYPE "SupportTicketPriority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "SupportMessageSenderType" AS ENUM ('user', 'admin', 'system');

-- AlterEnum
ALTER TYPE "AdminRole" ADD VALUE 'support_agent';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BillingProvider" ADD VALUE 'paymob';
ALTER TYPE "BillingProvider" ADD VALUE 'manual_transfer';

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "grant_reason" TEXT,
ADD COLUMN     "granted_by_admin_id" UUID;

-- CreateTable
CREATE TABLE "payment_channels" (
    "id" UUID NOT NULL,
    "country_code" "CountryCode" NOT NULL,
    "code" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "subtitle_ar" TEXT,
    "subtitle_en" TEXT,
    "type" "PaymentChannelType" NOT NULL,
    "provider" "PaymentProviderCode" NOT NULL,
    "account_title" TEXT,
    "account_identifier" TEXT,
    "instructions_ar" TEXT,
    "instructions_en" TEXT,
    "requires_receipt" BOOLEAN NOT NULL DEFAULT true,
    "requires_reference" BOOLEAN NOT NULL DEFAULT true,
    "show_on_web" BOOLEAN NOT NULL DEFAULT true,
    "show_on_android" BOOLEAN NOT NULL DEFAULT false,
    "show_on_ios" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_payment_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel_id" UUID NOT NULL,
    "country_code" "CountryCode" NOT NULL,
    "tier" "PlanTier" NOT NULL,
    "billing_cycle" "BillingCycle" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "currency_code" TEXT NOT NULL,
    "promo_code" TEXT,
    "discount_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "reference_number" TEXT NOT NULL,
    "reference_hash" TEXT NOT NULL,
    "receipt_object_key" TEXT,
    "sender_note" TEXT,
    "status" "ManualPaymentStatus" NOT NULL DEFAULT 'pending',
    "reviewed_by_admin_id" UUID,
    "review_note" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "subscription_id" UUID,
    "transaction_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manual_payment_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "ticket_number" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "category" "SupportTicketCategory" NOT NULL,
    "priority" "SupportTicketPriority" NOT NULL DEFAULT 'normal',
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'open',
    "subject" TEXT NOT NULL,
    "assigned_admin_id" UUID,
    "manual_payment_request_id" UUID,
    "unread_by_admin" INTEGER NOT NULL DEFAULT 0,
    "unread_by_user" INTEGER NOT NULL DEFAULT 0,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "sender_type" "SupportMessageSenderType" NOT NULL,
    "sender_user_id" UUID,
    "sender_admin_id" UUID,
    "content" TEXT NOT NULL,
    "attachment_object_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_channels_code_key" ON "payment_channels"("code");

-- CreateIndex
CREATE INDEX "payment_channels_country_code_is_active_sort_order_idx" ON "payment_channels"("country_code", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "manual_payment_requests_reference_hash_key" ON "manual_payment_requests"("reference_hash");

-- CreateIndex
CREATE INDEX "manual_payment_requests_status_created_at_idx" ON "manual_payment_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "manual_payment_requests_user_id_created_at_idx" ON "manual_payment_requests"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_number_key" ON "support_tickets"("ticket_number");

-- CreateIndex
CREATE INDEX "support_tickets_status_last_message_at_idx" ON "support_tickets"("status", "last_message_at");

-- CreateIndex
CREATE INDEX "support_tickets_user_id_last_message_at_idx" ON "support_tickets"("user_id", "last_message_at");

-- CreateIndex
CREATE INDEX "support_messages_ticket_id_created_at_idx" ON "support_messages"("ticket_id", "created_at");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_granted_by_admin_id_fkey" FOREIGN KEY ("granted_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_payment_requests" ADD CONSTRAINT "manual_payment_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_payment_requests" ADD CONSTRAINT "manual_payment_requests_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "payment_channels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_payment_requests" ADD CONSTRAINT "manual_payment_requests_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_payment_requests" ADD CONSTRAINT "manual_payment_requests_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_payment_requests" ADD CONSTRAINT "manual_payment_requests_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assigned_admin_id_fkey" FOREIGN KEY ("assigned_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_manual_payment_request_id_fkey" FOREIGN KEY ("manual_payment_request_id") REFERENCES "manual_payment_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_sender_admin_id_fkey" FOREIGN KEY ("sender_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

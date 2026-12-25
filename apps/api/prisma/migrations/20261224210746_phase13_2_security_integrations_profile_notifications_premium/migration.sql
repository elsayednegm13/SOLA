-- DropIndex
DROP INDEX "match_requests_receiver_id_status_is_super_like_created_at_idx";

-- AlterTable
ALTER TABLE "admin_users" ADD COLUMN     "avatar_object_key" TEXT,
ADD COLUMN     "kyc_digest_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "password_changed_at" TIMESTAMP(3),
ADD COLUMN     "token_version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "match_requests" ADD COLUMN     "is_priority" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "super_like_note" TEXT;

-- CreateTable
CREATE TABLE "message_reactions" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "emoji" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_reactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_password_reset_tokens" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMP(3),
    "requested_ip_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notification_reads" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "group_key" TEXT NOT NULL,
    "last_read_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_notification_reads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_configs" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'sandbox',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "encrypted_secrets" TEXT,
    "secret_hint" TEXT,
    "public_config_json" JSONB NOT NULL DEFAULT '{}',
    "sent_success_count" INTEGER NOT NULL DEFAULT 0,
    "sent_failure_count" INTEGER NOT NULL DEFAULT 0,
    "last_tested_at" TIMESTAMP(3),
    "last_error_message" TEXT,
    "updated_by_admin_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "message_reactions_message_id_idx" ON "message_reactions"("message_id");

-- CreateIndex
CREATE UNIQUE INDEX "message_reactions_message_id_user_id_key" ON "message_reactions"("message_id", "user_id");

-- CreateIndex
CREATE INDEX "admin_password_reset_tokens_admin_user_id_created_at_idx" ON "admin_password_reset_tokens"("admin_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "admin_notification_reads_admin_user_id_group_key_key" ON "admin_notification_reads"("admin_user_id", "group_key");

-- CreateIndex
CREATE UNIQUE INDEX "integration_configs_provider_key" ON "integration_configs"("provider");

-- CreateIndex
CREATE INDEX "match_requests_receiver_id_status_is_super_like_is_priority_idx" ON "match_requests"("receiver_id", "status", "is_super_like", "is_priority", "created_at");

-- CreateIndex
CREATE INDEX "messages_conversation_id_sender_id_read_at_idx" ON "messages"("conversation_id", "sender_id", "read_at");

-- CreateIndex
CREATE INDEX "users_status_gender_seriousness_score_last_active_at_idx" ON "users"("status", "gender", "seriousness_score", "last_active_at");

-- CreateIndex
CREATE INDEX "verification_requests_type_status_created_at_idx" ON "verification_requests"("type", "status", "created_at");

-- AddForeignKey
ALTER TABLE "message_reactions" ADD CONSTRAINT "message_reactions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_reactions" ADD CONSTRAINT "message_reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_password_reset_tokens" ADD CONSTRAINT "admin_password_reset_tokens_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_notification_reads" ADD CONSTRAINT "admin_notification_reads_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_configs" ADD CONSTRAINT "integration_configs_updated_by_admin_id_fkey" FOREIGN KEY ("updated_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

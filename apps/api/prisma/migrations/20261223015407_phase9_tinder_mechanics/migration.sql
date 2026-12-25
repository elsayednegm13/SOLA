-- CreateEnum
CREATE TYPE "ProfileBoostSource" AS ENUM ('tier_quota', 'admin_grant');

-- DropIndex
DROP INDEX "match_requests_receiver_id_status_created_at_idx";

-- AlterTable
ALTER TABLE "daily_quota_usages" ADD COLUMN     "super_likes_used" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "match_requests" ADD COLUMN     "is_super_like" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "boosted_until" TIMESTAMP(3),
ADD COLUMN     "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "prompts_json" JSONB;

-- CreateTable
CREATE TABLE "profile_boost_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "source" "ProfileBoostSource" NOT NULL DEFAULT 'tier_quota',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profile_boost_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "profile_boost_logs_user_id_started_at_idx" ON "profile_boost_logs"("user_id", "started_at");

-- CreateIndex
CREATE INDEX "match_requests_receiver_id_status_is_super_like_created_at_idx" ON "match_requests"("receiver_id", "status", "is_super_like", "created_at");

-- CreateIndex
CREATE INDEX "match_requests_sender_id_is_super_like_created_at_idx" ON "match_requests"("sender_id", "is_super_like", "created_at");

-- CreateIndex
CREATE INDEX "profiles_boosted_until_idx" ON "profiles"("boosted_until");

-- CreateIndex
CREATE INDEX "users_last_active_at_idx" ON "users"("last_active_at");

-- AddForeignKey
ALTER TABLE "profile_boost_logs" ADD CONSTRAINT "profile_boost_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

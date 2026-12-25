-- CreateEnum
CREATE TYPE "CampaignType" AS ENUM ('announcement', 'occasion', 'offer');

-- CreateEnum
CREATE TYPE "CampaignThemeCode" AS ENUM ('brand_coral', 'gold_offer', 'eid_festive', 'ramadan_nights', 'national_day', 'royal_emerald');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('draft', 'active', 'paused', 'archived');

-- CreateEnum
CREATE TYPE "CampaignFrequency" AS ENUM ('once_per_user', 'once_per_day', 'every_session');

-- CreateEnum
CREATE TYPE "CampaignCtaAction" AS ENUM ('none', 'open_plans', 'open_explore', 'open_verify', 'open_profile_edit', 'external_url');

-- CreateEnum
CREATE TYPE "CampaignInteractionAction" AS ENUM ('viewed', 'clicked', 'dismissed');

-- CreateTable
CREATE TABLE "in_app_campaigns" (
    "id" UUID NOT NULL,
    "type" "CampaignType" NOT NULL,
    "theme_code" "CampaignThemeCode" NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'draft',
    "title_ar" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "badge_ar" TEXT,
    "badge_en" TEXT,
    "image_object_key" TEXT,
    "cta_label_ar" TEXT,
    "cta_label_en" TEXT,
    "cta_action" "CampaignCtaAction" NOT NULL DEFAULT 'none',
    "cta_external_url" TEXT,
    "dismiss_label_ar" TEXT,
    "dismiss_label_en" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 10,
    "frequency" "CampaignFrequency" NOT NULL DEFAULT 'once_per_user',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "target_countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "target_genders" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "target_tiers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_by_admin_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "in_app_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "in_app_campaign_interactions" (
    "id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" "CampaignInteractionAction" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "in_app_campaign_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "in_app_campaigns_status_starts_at_ends_at_idx" ON "in_app_campaigns"("status", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "in_app_campaigns_priority_idx" ON "in_app_campaigns"("priority");

-- CreateIndex
CREATE INDEX "in_app_campaign_interactions_campaign_id_user_id_action_cre_idx" ON "in_app_campaign_interactions"("campaign_id", "user_id", "action", "created_at");

-- CreateIndex
CREATE INDEX "in_app_campaign_interactions_campaign_id_action_idx" ON "in_app_campaign_interactions"("campaign_id", "action");

-- AddForeignKey
ALTER TABLE "in_app_campaigns" ADD CONSTRAINT "in_app_campaigns_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "in_app_campaign_interactions" ADD CONSTRAINT "in_app_campaign_interactions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "in_app_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "in_app_campaign_interactions" ADD CONSTRAINT "in_app_campaign_interactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('male', 'female');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('ar', 'en');

-- CreateEnum
CREATE TYPE "CountryCode" AS ENUM ('QA', 'SA', 'AE', 'KW', 'JO', 'EG');

-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('free', 'gold', 'diamond');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('monthly', 'six_months');

-- CreateEnum
CREATE TYPE "SkinToneCode" AS ENUM ('fair', 'wheatish', 'olive', 'tan', 'deep');

-- CreateEnum
CREATE TYPE "PrayerLevelCode" AS ENUM ('five_daily', 'most_prayers', 'striving', 'occasionally');

-- CreateEnum
CREATE TYPE "MarriageTimelineCode" AS ENUM ('within_6_months', 'six_to_twelve_months', 'within_2_years', 'when_right_match');

-- CreateEnum
CREATE TYPE "CityCode" AS ENUM ('doha', 'riyadh', 'jeddah', 'dubai', 'abu_dhabi', 'kuwait_city', 'amman', 'cairo', 'alexandria');

-- CreateEnum
CREATE TYPE "IdDocType" AS ENUM ('national_id', 'passport', 'driver_license');

-- CreateEnum
CREATE TYPE "IdVerificationStatus" AS ENUM ('none', 'pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "MatchRequestStatus" AS ENUM ('pending', 'accepted', 'declined', 'expired');

-- CreateEnum
CREATE TYPE "ChatStage" AS ENUM ('icebreaker', 'chat', 'serious_pending', 'serious_confirmed', 'closed');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('super_admin', 'female_moderator', 'male_moderator', 'kyc_officer', 'finance_manager');

-- CreateEnum
CREATE TYPE "ReportReasonCode" AS ENUM ('inappropriate_language', 'external_contact_solicitation', 'fake_profile', 'harassment', 'other');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'suspended', 'banned', 'deleted');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('ios', 'android', 'web');

-- CreateEnum
CREATE TYPE "CooldownIdentifierType" AS ENUM ('phone', 'device');

-- CreateEnum
CREATE TYPE "CooldownReason" AS ENUM ('deleted_account', 'permanent_ban');

-- CreateEnum
CREATE TYPE "VerificationRequestType" AS ENUM ('live_selfie', 'government_id');

-- CreateEnum
CREATE TYPE "VerificationRequestStatus" AS ENUM ('pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "PhotoRevealStatus" AS ENUM ('requested', 'approved', 'revoked');

-- CreateEnum
CREATE TYPE "DailySuggestionAction" AS ENUM ('pending', 'liked', 'passed');

-- CreateEnum
CREATE TYPE "QuestionKind" AS ENUM ('icebreaker', 'daily');

-- CreateEnum
CREATE TYPE "MessageSenderType" AS ENUM ('user', 'system');

-- CreateEnum
CREATE TYPE "BillingProvider" AS ENUM ('apple_iap', 'google_play', 'web_sandbox', 'qpay', 'myfatoorah', 'fawry', 'tap', 'grant');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('active', 'cancelled', 'expired', 'grace_period');

-- CreateEnum
CREATE TYPE "PaymentTransactionStatus" AS ENUM ('pending', 'succeeded', 'failed', 'refunded');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('open', 'in_review', 'resolved', 'dismissed');

-- CreateEnum
CREATE TYPE "ContentFilterMatchType" AS ENUM ('word', 'regex');

-- CreateEnum
CREATE TYPE "ContentFilterCategory" AS ENUM ('profanity', 'solicitation', 'contact_leak', 'external_app');

-- CreateEnum
CREATE TYPE "ContentFilterSeverity" AS ENUM ('block', 'flag');

-- CreateEnum
CREATE TYPE "FlaggedContentSource" AS ENUM ('bio', 'intro', 'icebreaker', 'chat');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "phone_encrypted" TEXT NOT NULL,
    "phone_hash" TEXT NOT NULL,
    "country_code" "CountryCode" NOT NULL,
    "gender" "Gender",
    "language" "Language" NOT NULL DEFAULT 'ar',
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "role" TEXT NOT NULL DEFAULT 'user',
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "selfie_verified" BOOLEAN NOT NULL DEFAULT false,
    "selfie_verified_at" TIMESTAMP(3),
    "id_verified" BOOLEAN NOT NULL DEFAULT false,
    "id_status" "IdVerificationStatus" NOT NULL DEFAULT 'none',
    "seriousness_score" INTEGER NOT NULL DEFAULT 50,
    "referral_code" TEXT NOT NULL,
    "referred_by_user_id" UUID,
    "invite_count" INTEGER NOT NULL DEFAULT 0,
    "last_active_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "device_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by_token_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_hash" TEXT NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "push_token" TEXT,
    "app_version" TEXT,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cooldown_registry" (
    "id" UUID NOT NULL,
    "identifier_type" "CooldownIdentifierType" NOT NULL,
    "identifier_hash" TEXT NOT NULL,
    "reason" "CooldownReason" NOT NULL,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cooldown_registry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "user_id" UUID NOT NULL,
    "first_name" TEXT,
    "age" INTEGER,
    "city_code" "CityCode",
    "neighborhood" TEXT,
    "height_cm" INTEGER,
    "weight_kg" INTEGER,
    "skin_tone" "SkinToneCode",
    "prayer_level" "PrayerLevelCode",
    "religious_practice" TEXT,
    "education" TEXT,
    "occupation" TEXT,
    "marital_status" TEXT,
    "children_status" TEXT,
    "marriage_timeline" "MarriageTimelineCode",
    "bio" TEXT,
    "values" JSONB NOT NULL DEFAULT '[]',
    "voice_bio_key" TEXT,
    "voice_bio_seconds" INTEGER,
    "completion_pct" INTEGER NOT NULL DEFAULT 0,
    "quiz_completed" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "compatibility_quiz_questions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "question_ar" TEXT NOT NULL,
    "question_en" TEXT NOT NULL,
    "options_json" JSONB NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "compatibility_quiz_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compatibility_quiz_answers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "selected_option_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "compatibility_quiz_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "VerificationRequestType" NOT NULL,
    "doc_type" "IdDocType",
    "full_name_encrypted" TEXT,
    "doc_last4" TEXT,
    "front_object_key" TEXT,
    "back_object_key" TEXT,
    "selfie_object_key" TEXT,
    "status" "VerificationRequestStatus" NOT NULL DEFAULT 'pending',
    "reject_reason" TEXT,
    "reviewed_by_admin_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "purge_scheduled_at" TIMESTAMP(3),
    "purged_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_photos" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "original_object_key" TEXT NOT NULL,
    "blurred_object_key" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "exif_stripped" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privacy_settings" (
    "user_id" UUID NOT NULL,
    "blur_my_photos" BOOLEAN NOT NULL DEFAULT true,
    "incognito_mode" BOOLEAN NOT NULL DEFAULT false,
    "wali_mode" BOOLEAN NOT NULL DEFAULT false,
    "wali_name_encrypted" TEXT,
    "wali_phone_encrypted" TEXT,
    "travel_city_code" "CityCode",
    "daily_request_cap" INTEGER NOT NULL DEFAULT 10,
    "pause_matchmaking" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "privacy_settings_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "blocked_cities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "city_code" "CityCode" NOT NULL,

    CONSTRAINT "blocked_cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocked_users" (
    "id" UUID NOT NULL,
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo_reveal_permissions" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "viewer_user_id" UUID NOT NULL,
    "status" "PhotoRevealStatus" NOT NULL DEFAULT 'requested',
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "photo_reveal_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_suggestions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "suggested_user_id" UUID NOT NULL,
    "suggestion_date" DATE NOT NULL,
    "compatibility_score" INTEGER NOT NULL,
    "action" "DailySuggestionAction" NOT NULL DEFAULT 'pending',
    "is_weekly_vip" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acted_at" TIMESTAMP(3),

    CONSTRAINT "daily_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_requests" (
    "id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "receiver_id" UUID NOT NULL,
    "intro_sentence" TEXT NOT NULL,
    "status" "MatchRequestStatus" NOT NULL DEFAULT 'pending',
    "selected_question_id" UUID,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),

    CONSTRAINT "match_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_quota_usages" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "quota_date" DATE NOT NULL,
    "likes_used" INTEGER NOT NULL DEFAULT 0,
    "requests_received" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "daily_quota_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_bank" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "QuestionKind" NOT NULL,
    "category_ar" TEXT NOT NULL,
    "category_en" TEXT NOT NULL,
    "text_ar" TEXT NOT NULL,
    "text_en" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "question_bank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "male_user_id" UUID NOT NULL,
    "female_user_id" UUID NOT NULL,
    "stage" "ChatStage" NOT NULL DEFAULT 'icebreaker',
    "icebreaker_question_id" UUID NOT NULL,
    "male_icebreaker_answer" TEXT,
    "female_icebreaker_answer" TEXT,
    "icebreaker_revealed_at" TIMESTAMP(3),
    "daily_question_index" INTEGER NOT NULL DEFAULT 0,
    "daily_question_answered_by_male" BOOLEAN NOT NULL DEFAULT false,
    "daily_question_answered_by_female" BOOLEAN NOT NULL DEFAULT false,
    "male_serious_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "female_serious_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "serious_confirmed_at" TIMESTAMP(3),
    "family_step_unlocked_at" TIMESTAMP(3),
    "wali_contact_shared_at" TIMESTAMP(3),
    "last_message_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID,
    "sender_type" "MessageSenderType" NOT NULL,
    "content" TEXT,
    "is_daily_answer" BOOLEAN NOT NULL DEFAULT false,
    "media_original_key" TEXT,
    "media_blurred_key" TEXT,
    "media_revealed" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "behavior_ratings" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "rater_user_id" UUID NOT NULL,
    "rated_user_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "behavior_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "country_pricing" (
    "country_code" "CountryCode" NOT NULL,
    "currency_code" TEXT NOT NULL,
    "currency_symbol_ar" TEXT NOT NULL,
    "currency_symbol_en" TEXT NOT NULL,
    "gold_monthly_price" DECIMAL(10,2) NOT NULL,
    "gold_six_months_price" DECIMAL(10,2) NOT NULL,
    "diamond_monthly_price" DECIMAL(10,2) NOT NULL,
    "apple_gold_monthly_product_id" TEXT,
    "apple_gold_six_months_product_id" TEXT,
    "apple_diamond_monthly_product_id" TEXT,
    "google_gold_monthly_product_id" TEXT,
    "google_gold_six_months_product_id" TEXT,
    "google_diamond_monthly_product_id" TEXT,
    "enabled_web_gateways" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "country_pricing_pkey" PRIMARY KEY ("country_code")
);

-- CreateTable
CREATE TABLE "promo_codes" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "discount_percent" INTEGER NOT NULL,
    "max_uses" INTEGER,
    "current_uses" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "promo_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tier" "PlanTier" NOT NULL,
    "billing_cycle" "BillingCycle" NOT NULL,
    "provider" "BillingProvider" NOT NULL,
    "external_subscription_id" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'active',
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "subscription_id" UUID,
    "provider" "BillingProvider" NOT NULL,
    "country_code" "CountryCode" NOT NULL,
    "currency_code" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "discount_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "promo_code" TEXT,
    "status" "PaymentTransactionStatus" NOT NULL DEFAULT 'pending',
    "external_ref" TEXT NOT NULL,
    "raw_payload_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reported_user_id" UUID NOT NULL,
    "reporter_gender" "Gender" NOT NULL,
    "conversation_id" UUID,
    "reason_code" "ReportReasonCode" NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'open',
    "assigned_admin_id" UUID,
    "resolution_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_filter_rules" (
    "id" UUID NOT NULL,
    "pattern" TEXT NOT NULL,
    "match_type" "ContentFilterMatchType" NOT NULL,
    "category" "ContentFilterCategory" NOT NULL,
    "severity" "ContentFilterSeverity" NOT NULL DEFAULT 'block',
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "content_filter_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flagged_content_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "source" "FlaggedContentSource" NOT NULL,
    "original_text" TEXT NOT NULL,
    "matched_rule" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flagged_content_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL,
    "gender" "Gender" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_refresh_tokens" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "metadata_json" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_remote_config" (
    "key" TEXT NOT NULL,
    "value_json" JSONB NOT NULL,
    "description" TEXT,
    "updated_by_admin_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_remote_config_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_hash_key" ON "users"("phone_hash");

-- CreateIndex
CREATE UNIQUE INDEX "users_referral_code_key" ON "users"("referral_code");

-- CreateIndex
CREATE INDEX "users_country_code_gender_status_idx" ON "users"("country_code", "gender", "status");

-- CreateIndex
CREATE INDEX "users_status_deleted_at_idx" ON "users"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "users_referred_by_user_id_idx" ON "users"("referred_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "user_devices_device_hash_idx" ON "user_devices"("device_hash");

-- CreateIndex
CREATE UNIQUE INDEX "user_devices_user_id_device_hash_key" ON "user_devices"("user_id", "device_hash");

-- CreateIndex
CREATE UNIQUE INDEX "cooldown_registry_identifier_hash_key" ON "cooldown_registry"("identifier_hash");

-- CreateIndex
CREATE INDEX "cooldown_registry_identifier_type_expires_at_idx" ON "cooldown_registry"("identifier_type", "expires_at");

-- CreateIndex
CREATE INDEX "profiles_city_code_age_idx" ON "profiles"("city_code", "age");

-- CreateIndex
CREATE INDEX "profiles_prayer_level_idx" ON "profiles"("prayer_level");

-- CreateIndex
CREATE INDEX "profiles_marriage_timeline_idx" ON "profiles"("marriage_timeline");

-- CreateIndex
CREATE UNIQUE INDEX "compatibility_quiz_questions_code_key" ON "compatibility_quiz_questions"("code");

-- CreateIndex
CREATE INDEX "compatibility_quiz_questions_is_active_sort_order_idx" ON "compatibility_quiz_questions"("is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "compatibility_quiz_answers_user_id_question_id_key" ON "compatibility_quiz_answers"("user_id", "question_id");

-- CreateIndex
CREATE INDEX "verification_requests_user_id_type_status_idx" ON "verification_requests"("user_id", "type", "status");

-- CreateIndex
CREATE INDEX "verification_requests_status_created_at_idx" ON "verification_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "verification_requests_purge_scheduled_at_purged_at_idx" ON "verification_requests"("purge_scheduled_at", "purged_at");

-- CreateIndex
CREATE INDEX "user_photos_user_id_is_primary_sort_order_idx" ON "user_photos"("user_id", "is_primary", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "blocked_cities_user_id_city_code_key" ON "blocked_cities"("user_id", "city_code");

-- CreateIndex
CREATE INDEX "blocked_users_blocked_id_idx" ON "blocked_users"("blocked_id");

-- CreateIndex
CREATE UNIQUE INDEX "blocked_users_blocker_id_blocked_id_key" ON "blocked_users"("blocker_id", "blocked_id");

-- CreateIndex
CREATE INDEX "photo_reveal_permissions_viewer_user_id_status_idx" ON "photo_reveal_permissions"("viewer_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "photo_reveal_permissions_owner_user_id_viewer_user_id_key" ON "photo_reveal_permissions"("owner_user_id", "viewer_user_id");

-- CreateIndex
CREATE INDEX "daily_suggestions_user_id_suggestion_date_action_idx" ON "daily_suggestions"("user_id", "suggestion_date", "action");

-- CreateIndex
CREATE UNIQUE INDEX "daily_suggestions_user_id_suggested_user_id_suggestion_date_key" ON "daily_suggestions"("user_id", "suggested_user_id", "suggestion_date");

-- CreateIndex
CREATE INDEX "match_requests_receiver_id_status_created_at_idx" ON "match_requests"("receiver_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "match_requests_expires_at_status_idx" ON "match_requests"("expires_at", "status");

-- CreateIndex
CREATE UNIQUE INDEX "match_requests_sender_id_receiver_id_key" ON "match_requests"("sender_id", "receiver_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_quota_usages_user_id_quota_date_key" ON "daily_quota_usages"("user_id", "quota_date");

-- CreateIndex
CREATE UNIQUE INDEX "question_bank_code_key" ON "question_bank"("code");

-- CreateIndex
CREATE INDEX "question_bank_kind_is_active_sort_order_idx" ON "question_bank"("kind", "is_active", "sort_order");

-- CreateIndex
CREATE INDEX "conversations_male_user_id_stage_last_message_at_idx" ON "conversations"("male_user_id", "stage", "last_message_at");

-- CreateIndex
CREATE INDEX "conversations_female_user_id_stage_last_message_at_idx" ON "conversations"("female_user_id", "stage", "last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_male_user_id_female_user_id_key" ON "conversations"("male_user_id", "female_user_id");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "behavior_ratings_rated_user_id_idx" ON "behavior_ratings"("rated_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "behavior_ratings_conversation_id_rater_user_id_key" ON "behavior_ratings"("conversation_id", "rater_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "promo_codes_code_key" ON "promo_codes"("code");

-- CreateIndex
CREATE INDEX "subscriptions_user_id_status_ends_at_idx" ON "subscriptions"("user_id", "status", "ends_at");

-- CreateIndex
CREATE INDEX "subscriptions_external_subscription_id_idx" ON "subscriptions"("external_subscription_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_external_ref_key" ON "payment_transactions"("external_ref");

-- CreateIndex
CREATE INDEX "payment_transactions_user_id_created_at_idx" ON "payment_transactions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_reporter_gender_status_created_at_idx" ON "reports"("reporter_gender", "status", "created_at");

-- CreateIndex
CREATE INDEX "reports_reported_user_id_idx" ON "reports"("reported_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "content_filter_rules_pattern_key" ON "content_filter_rules"("pattern");

-- CreateIndex
CREATE INDEX "content_filter_rules_is_active_category_idx" ON "content_filter_rules"("is_active", "category");

-- CreateIndex
CREATE INDEX "flagged_content_logs_user_id_created_at_idx" ON "flagged_content_logs"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE INDEX "admin_users_role_gender_is_active_idx" ON "admin_users"("role", "gender", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "admin_refresh_tokens_token_hash_key" ON "admin_refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "admin_refresh_tokens_admin_user_id_idx" ON "admin_refresh_tokens"("admin_user_id");

-- CreateIndex
CREATE INDEX "admin_audit_logs_admin_user_id_created_at_idx" ON "admin_audit_logs"("admin_user_id", "created_at");

-- CreateIndex
CREATE INDEX "admin_audit_logs_target_type_target_id_idx" ON "admin_audit_logs"("target_type", "target_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_referred_by_user_id_fkey" FOREIGN KEY ("referred_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compatibility_quiz_answers" ADD CONSTRAINT "compatibility_quiz_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compatibility_quiz_answers" ADD CONSTRAINT "compatibility_quiz_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "compatibility_quiz_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_requests" ADD CONSTRAINT "verification_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_requests" ADD CONSTRAINT "verification_requests_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_settings" ADD CONSTRAINT "privacy_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_cities" ADD CONSTRAINT "blocked_cities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_users" ADD CONSTRAINT "blocked_users_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocked_users" ADD CONSTRAINT "blocked_users_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_reveal_permissions" ADD CONSTRAINT "photo_reveal_permissions_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_reveal_permissions" ADD CONSTRAINT "photo_reveal_permissions_viewer_user_id_fkey" FOREIGN KEY ("viewer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_suggestions" ADD CONSTRAINT "daily_suggestions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_suggestions" ADD CONSTRAINT "daily_suggestions_suggested_user_id_fkey" FOREIGN KEY ("suggested_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_selected_question_id_fkey" FOREIGN KEY ("selected_question_id") REFERENCES "question_bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_quota_usages" ADD CONSTRAINT "daily_quota_usages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_male_user_id_fkey" FOREIGN KEY ("male_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_female_user_id_fkey" FOREIGN KEY ("female_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_icebreaker_question_id_fkey" FOREIGN KEY ("icebreaker_question_id") REFERENCES "question_bank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "behavior_ratings" ADD CONSTRAINT "behavior_ratings_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "behavior_ratings" ADD CONSTRAINT "behavior_ratings_rater_user_id_fkey" FOREIGN KEY ("rater_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "behavior_ratings" ADD CONSTRAINT "behavior_ratings_rated_user_id_fkey" FOREIGN KEY ("rated_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_user_id_fkey" FOREIGN KEY ("reported_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_assigned_admin_id_fkey" FOREIGN KEY ("assigned_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flagged_content_logs" ADD CONSTRAINT "flagged_content_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_refresh_tokens" ADD CONSTRAINT "admin_refresh_tokens_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_remote_config" ADD CONSTRAINT "app_remote_config_updated_by_admin_id_fkey" FOREIGN KEY ("updated_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

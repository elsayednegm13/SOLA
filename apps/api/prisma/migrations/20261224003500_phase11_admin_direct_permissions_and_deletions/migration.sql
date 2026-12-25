-- DropForeignKey
ALTER TABLE "admin_audit_logs" DROP CONSTRAINT "admin_audit_logs_admin_user_id_fkey";

-- AlterTable
ALTER TABLE "admin_audit_logs" ALTER COLUMN "admin_user_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "admin_users" ADD COLUMN     "direct_permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "linked_user_id" UUID,
ADD COLUMN     "revoked_permissions" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_linked_user_id_key" ON "admin_users"("linked_user_id");

-- AddForeignKey
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_linked_user_id_fkey" FOREIGN KEY ("linked_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


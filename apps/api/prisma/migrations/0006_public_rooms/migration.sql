-- AlterTable
ALTER TABLE "games" ADD COLUMN "is_public" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "games_is_public_status_idx" ON "games"("is_public", "status");

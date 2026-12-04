-- CreateTable
CREATE TABLE "chat_reports" (
    "id" SERIAL NOT NULL,
    "message_id" INTEGER NOT NULL,
    "game_id" TEXT NOT NULL,
    "reporter_device_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chat_reports_message_id_reporter_device_id_key" ON "chat_reports"("message_id", "reporter_device_id");

-- AddForeignKey
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "game_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

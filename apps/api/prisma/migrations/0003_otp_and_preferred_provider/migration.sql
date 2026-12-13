-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "start_otp_encrypted" TEXT,
ADD COLUMN     "end_otp_encrypted" TEXT,
ADD COLUMN     "preferred_provider_id" UUID;

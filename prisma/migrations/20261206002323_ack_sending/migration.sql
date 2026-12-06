-- AlterTable
ALTER TABLE `bookings` MODIFY `ack_status` ENUM('none', 'sending', 'sent', 'failed') NOT NULL DEFAULT 'none';

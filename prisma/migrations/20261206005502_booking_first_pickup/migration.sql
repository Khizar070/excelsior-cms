-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `first_pickup_at` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `bookings_first_pickup_at_idx` ON `bookings`(`first_pickup_at`);

-- Backfill from existing journeys
UPDATE `bookings` b
  JOIN (SELECT `booking_id`, MIN(`pickup_at`) AS first_pickup FROM `journeys` GROUP BY `booking_id`) j ON j.`booking_id` = b.`id`
  SET b.`first_pickup_at` = j.first_pickup;

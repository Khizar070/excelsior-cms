-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `anonymised_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `sync_runs` ADD COLUMN `changed_refs_json` JSON NULL,
    ADD COLUMN `kind` ENUM('sync', 'initial_load', 'reconcile') NOT NULL DEFAULT 'sync';

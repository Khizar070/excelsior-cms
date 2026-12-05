-- CreateTable
CREATE TABLE `partners` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `partners_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookings` (
    `id` VARCHAR(191) NOT NULL,
    `partner_id` VARCHAR(191) NOT NULL,
    `partner_ref` VARCHAR(50) NOT NULL,
    `booking_reference` VARCHAR(50) NULL,
    `order_ref` VARCHAR(100) NULL,
    `status` ENUM('PCON', 'ACON', 'PAMM', 'AAMM', 'PCAN', 'ACAN') NOT NULL,
    `booking_type` ENUM('Arrival', 'Departure', 'Return transfer', 'Tailormade') NOT NULL,
    `vehicle_name` VARCHAR(191) NULL,
    `unit_type` ENUM('vehicle', 'passenger') NULL,
    `unit_count` INTEGER NULL,
    `adults` INTEGER NOT NULL DEFAULT 0,
    `children` INTEGER NOT NULL DEFAULT 0,
    `infants` INTEGER NOT NULL DEFAULT 0,
    `language` CHAR(2) NULL,
    `lead_title` VARCHAR(20) NULL,
    `lead_first` VARCHAR(191) NULL,
    `lead_last` VARCHAR(191) NULL,
    `lead_name` VARCHAR(191) NULL,
    `lead_phone` VARCHAR(50) NULL,
    `currency` CHAR(3) NULL,
    `decimal_places` INTEGER NOT NULL DEFAULT 2,
    `cost_transfer` INTEGER NOT NULL DEFAULT 0,
    `cost_extras` INTEGER NOT NULL DEFAULT 0,
    `cost_credits` INTEGER NOT NULL DEFAULT 0,
    `date_booked_utc` DATETIME(3) NULL,
    `date_modified_utc` DATETIME(3) NULL,
    `date_cancelled_utc` DATETIME(3) NULL,
    `last_action_utc` DATETIME(3) NULL,
    `has_open_query` BOOLEAN NOT NULL DEFAULT false,
    `ack_status` ENUM('none', 'sent', 'failed') NOT NULL DEFAULT 'none',
    `raw_json` JSON NOT NULL,
    `raw_hash` CHAR(64) NOT NULL,
    `synced_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `bookings_status_idx`(`status`),
    INDEX `bookings_last_action_utc_idx`(`last_action_utc`),
    INDEX `bookings_booking_reference_idx`(`booking_reference`),
    UNIQUE INDEX `bookings_partner_id_partner_ref_key`(`partner_id`, `partner_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journeys` (
    `id` VARCHAR(191) NOT NULL,
    `booking_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('arrival', 'departure', 'tailormade') NOT NULL,
    `pickup_local` VARCHAR(19) NULL,
    `pickup_at` DATETIME(3) NULL,
    `flight_time_local` VARCHAR(19) NULL,
    `pickup_gateway_type` VARCHAR(30) NULL,
    `pickup_gateway_name` VARCHAR(191) NULL,
    `pickup_gateway_code` VARCHAR(20) NULL,
    `pickup_accom_name` VARCHAR(255) NULL,
    `pickup_accom_address1` VARCHAR(255) NULL,
    `pickup_accom_address2` VARCHAR(255) NULL,
    `pickup_accom_address3` VARCHAR(255) NULL,
    `pickup_accom_telephone` VARCHAR(50) NULL,
    `pickup_address_line1` VARCHAR(255) NULL,
    `pickup_address_line2` VARCHAR(255) NULL,
    `pickup_address_city` VARCHAR(191) NULL,
    `pickup_address_postcode` VARCHAR(20) NULL,
    `pickup_flight_number` VARCHAR(20) NULL,
    `pickup_ship_name` VARCHAR(191) NULL,
    `pickup_cruise_line` VARCHAR(191) NULL,
    `pickup_train_number` VARCHAR(50) NULL,
    `pickup_bus_number` VARCHAR(50) NULL,
    `dropoff_gateway_type` VARCHAR(30) NULL,
    `dropoff_gateway_name` VARCHAR(191) NULL,
    `dropoff_gateway_code` VARCHAR(20) NULL,
    `dropoff_accom_name` VARCHAR(255) NULL,
    `dropoff_accom_address1` VARCHAR(255) NULL,
    `dropoff_accom_address2` VARCHAR(255) NULL,
    `dropoff_accom_address3` VARCHAR(255) NULL,
    `dropoff_accom_telephone` VARCHAR(50) NULL,
    `dropoff_address_line1` VARCHAR(255) NULL,
    `dropoff_address_line2` VARCHAR(255) NULL,
    `dropoff_address_city` VARCHAR(191) NULL,
    `dropoff_address_postcode` VARCHAR(20) NULL,
    `dropoff_flight_number` VARCHAR(20) NULL,
    `dropoff_ship_name` VARCHAR(191) NULL,
    `dropoff_cruise_line` VARCHAR(191) NULL,
    `dropoff_train_number` VARCHAR(50) NULL,
    `dropoff_bus_number` VARCHAR(50) NULL,
    `origin_gateway_type` VARCHAR(30) NULL,
    `origin_gateway_name` VARCHAR(191) NULL,
    `origin_gateway_code` VARCHAR(20) NULL,
    `destination_gateway_type` VARCHAR(30) NULL,
    `destination_gateway_name` VARCHAR(191) NULL,
    `destination_gateway_code` VARCHAR(20) NULL,
    `new_pickup_location` VARCHAR(255) NULL,
    `new_pickup_address1` VARCHAR(255) NULL,
    `new_pickup_address2` VARCHAR(255) NULL,
    `new_pickup_address3` VARCHAR(255) NULL,
    `country_code` CHAR(2) NULL,
    `additional_info` TEXT NULL,
    `optional_extras_json` JSON NULL,

    INDEX `journeys_pickup_at_idx`(`pickup_at`),
    UNIQUE INDEX `journeys_booking_id_kind_key`(`booking_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_versions` (
    `id` VARCHAR(191) NOT NULL,
    `booking_id` VARCHAR(191) NOT NULL,
    `raw_json` JSON NOT NULL,
    `raw_hash` CHAR(64) NOT NULL,
    `captured_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `booking_versions_booking_id_captured_at_idx`(`booking_id`, `captured_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_events` (
    `id` VARCHAR(191) NOT NULL,
    `booking_id` VARCHAR(191) NOT NULL,
    `type` ENUM('synced', 'status_ack', 'reconfirm', 'query', 'allocation', 'deallocation', 'note') NOT NULL,
    `payload` JSON NULL,
    `result` JSON NULL,
    `user_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `booking_events_booking_id_created_at_idx`(`booking_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notes` (
    `id` VARCHAR(191) NOT NULL,
    `booking_id` VARCHAR(191) NOT NULL,
    `note_date_utc` DATETIME(3) NOT NULL,
    `author` VARCHAR(191) NULL,
    `text` TEXT NOT NULL,
    `source` ENUM('api', 'local') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notes_booking_id_note_date_utc_idx`(`booking_id`, `note_date_utc`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `drivers` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `phone_e164` VARCHAR(16) NOT NULL,
    `preferred_contact` ENUM('VOICE', 'SMS', 'VIBER', 'WHATSAPP') NOT NULL,
    `contact_methods` JSON NULL,
    `license_number` VARCHAR(50) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vehicles` (
    `id` VARCHAR(191) NOT NULL,
    `make` VARCHAR(100) NULL,
    `model` VARCHAR(100) NULL,
    `colour` VARCHAR(50) NULL,
    `registration` VARCHAR(20) NOT NULL,
    `description` VARCHAR(255) NULL,
    `seats` INTEGER NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `vehicles_registration_key`(`registration`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `allocations` (
    `id` VARCHAR(191) NOT NULL,
    `booking_id` VARCHAR(191) NOT NULL,
    `journey_id` VARCHAR(191) NULL,
    `vehicle_identifier` VARCHAR(40) NOT NULL,
    `driver_id` VARCHAR(191) NULL,
    `vehicle_id` VARCHAR(191) NULL,
    `sent_at` DATETIME(3) NULL,
    `http_status` INTEGER NULL,
    `response_json` JSON NULL,
    `deallocated_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `allocations_booking_id_vehicle_identifier_idx`(`booking_id`, `vehicle_identifier`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_runs` (
    `id` VARCHAR(191) NOT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finished_at` DATETIME(3) NULL,
    `window_from` DATETIME(3) NOT NULL,
    `window_to` DATETIME(3) NOT NULL,
    `pages` INTEGER NOT NULL DEFAULT 0,
    `bookings_seen` INTEGER NOT NULL DEFAULT 0,
    `bookings_changed` INTEGER NOT NULL DEFAULT 0,
    `errors_json` JSON NULL,
    `warnings_json` JSON NULL,
    `status` ENUM('running', 'success', 'partial', 'failed') NOT NULL DEFAULT 'running',

    INDEX `sync_runs_started_at_idx`(`started_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_calls` (
    `id` VARCHAR(191) NOT NULL,
    `method` VARCHAR(10) NOT NULL,
    `path` VARCHAR(255) NOT NULL,
    `http_status` INTEGER NULL,
    `duration_ms` INTEGER NOT NULL,
    `error_category` VARCHAR(50) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `api_calls_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` ENUM('admin', 'operator') NOT NULL DEFAULT 'operator',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `settings` (
    `key` VARCHAR(100) NOT NULL,
    `value` TEXT NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_partner_id_fkey` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journeys` ADD CONSTRAINT `journeys_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_versions` ADD CONSTRAINT `booking_versions_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_events` ADD CONSTRAINT `booking_events_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_events` ADD CONSTRAINT `booking_events_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notes` ADD CONSTRAINT `notes_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `allocations` ADD CONSTRAINT `allocations_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `allocations` ADD CONSTRAINT `allocations_journey_id_fkey` FOREIGN KEY (`journey_id`) REFERENCES `journeys`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `allocations` ADD CONSTRAINT `allocations_driver_id_fkey` FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `allocations` ADD CONSTRAINT `allocations_vehicle_id_fkey` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `push_invoice_event` (
	`created_at` integer NOT NULL,
	`invoice_id` text NOT NULL,
	`sequence` integer PRIMARY KEY AUTOINCREMENT,
	CONSTRAINT `fk_push_invoice_event_invoice_id_invoice_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoice`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `push_subscription` (
	`auth` text NOT NULL,
	`endpoint` text PRIMARY KEY,
	`last_event` integer NOT NULL,
	`lease_id` text,
	`lease_until` integer,
	`locale` text NOT NULL,
	`p256dh` text NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_push_subscription_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `anaf_entity` ADD `initial_scan_complete` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `anaf_entity_pending_invoice` ADD `notify` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `push_invoice_event_created_idx` ON `push_invoice_event` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `push_invoice_event_invoice_idx` ON `push_invoice_event` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `push_subscription_user_idx` ON `push_subscription` (`user_id`);
--> statement-breakpoint
-- Existing entities with a completed read already have an import baseline.
UPDATE `anaf_entity` SET `initial_scan_complete` = 1 WHERE `last_scanned_at` IS NOT NULL;

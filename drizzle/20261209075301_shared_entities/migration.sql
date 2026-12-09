CREATE TABLE `anaf_entity` (
	`address` text,
	`cif` text NOT NULL,
	`connection_user_id` text,
	`environment` text NOT NULL,
	`id` text PRIMARY KEY,
	`last_scanned_at` integer,
	`name` text NOT NULL,
	`registration_number` text,
	`run_id` text,
	`run_until` integer,
	`scan_from` integer,
	`scan_page` integer,
	`scan_to` integer,
	`sync_error` text,
	CONSTRAINT `fk_anaf_entity_connection_user_id_anaf_connection_user_id_fk` FOREIGN KEY (`connection_user_id`) REFERENCES `anaf_connection`(`user_id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `anaf_entity_pending_invoice` (
	`attempts` integer DEFAULT 0 NOT NULL,
	`direction` text NOT NULL,
	`entity_id` text NOT NULL,
	`message_id` text NOT NULL,
	CONSTRAINT `anaf_entity_pending_invoice_pk` PRIMARY KEY(`entity_id`, `message_id`),
	CONSTRAINT `fk_anaf_entity_pending_invoice_entity_id_anaf_entity_id_fk` FOREIGN KEY (`entity_id`) REFERENCES `anaf_entity`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `anaf_authorization` ADD `entity` text;--> statement-breakpoint
ALTER TABLE `invoice` ADD `entity_id` text REFERENCES anaf_entity(id);--> statement-breakpoint
DROP INDEX `invoice_source_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `anaf_entity_scope_idx` ON `anaf_entity` (`environment`,`cif`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_entity_source_idx` ON `invoice` (`entity_id`,`message_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_source_idx` ON `invoice` (`user_id`,`environment`,`cif`,`message_id`) WHERE ("invoice"."entity_id" is null);
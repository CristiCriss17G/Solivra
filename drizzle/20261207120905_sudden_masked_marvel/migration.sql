CREATE TABLE `anaf_pending_invoice` (
	`attempts` integer DEFAULT 0 NOT NULL,
	`direction` text NOT NULL,
	`message_id` text NOT NULL,
	`watch_id` text NOT NULL,
	CONSTRAINT `anaf_pending_invoice_pk` PRIMARY KEY(`watch_id`, `message_id`),
	CONSTRAINT `fk_anaf_pending_invoice_watch_id_anaf_watch_id_fk` FOREIGN KEY (`watch_id`) REFERENCES `anaf_watch`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `anaf_watch` (
	`cif` text NOT NULL,
	`environment` text NOT NULL,
	`id` text PRIMARY KEY,
	`last_scanned_at` integer,
	`run_id` text,
	`run_until` integer,
	`scan_from` integer,
	`scan_page` integer,
	`scan_to` integer,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_anaf_watch_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `anaf_connection` ADD `reconnect_required` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `anaf_connection` ADD `refresh_lease` text;--> statement-breakpoint
ALTER TABLE `anaf_connection` ADD `refresh_until` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `anaf_watch_scope_idx` ON `anaf_watch` (`user_id`,`environment`,`cif`);
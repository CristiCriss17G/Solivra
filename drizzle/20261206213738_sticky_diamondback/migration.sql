CREATE TABLE `invoice` (
	`archive_key` text NOT NULL,
	`cif` text NOT NULL,
	`currency` text NOT NULL,
	`customer_cif` text,
	`customer_name` text,
	`direction` text NOT NULL,
	`environment` text NOT NULL,
	`id` text PRIMARY KEY,
	`issue_date` text NOT NULL,
	`message_id` text NOT NULL,
	`number` text NOT NULL,
	`supplier_cif` text,
	`supplier_name` text,
	`total` text NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_invoice_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_source_idx` ON `invoice` (`user_id`,`environment`,`cif`,`message_id`);
CREATE TABLE `invoice_receipt` (
	`archive_key` text,
	`discarded` text,
	`entity_id` text NOT NULL,
	`invoice_id` text NOT NULL,
	`message_id` text NOT NULL,
	CONSTRAINT `invoice_receipt_pk` PRIMARY KEY(`entity_id`, `message_id`),
	CONSTRAINT `fk_invoice_receipt_entity_id_anaf_entity_id_fk` FOREIGN KEY (`entity_id`) REFERENCES `anaf_entity`(`id`)
);
--> statement-breakpoint
ALTER TABLE `invoice` ADD `accepted_at` integer;--> statement-breakpoint
ALTER TABLE `invoice` ADD `expires_at` integer;--> statement-breakpoint
CREATE INDEX `invoice_review_expiry_idx` ON `invoice` (`expires_at`) WHERE ("invoice"."accepted_at" is null);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_receipt_id_idx` ON `invoice_receipt` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `invoice_receipt_cleanup_idx` ON `invoice_receipt` (`invoice_id`) WHERE ("invoice_receipt"."archive_key" is not null);
--> statement-breakpoint
-- Earlier shared imports did not record an import timestamp. Start their review period at migration.
UPDATE `invoice`
SET `expires_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000 + 5184000000
WHERE `entity_id` IS NOT NULL;
--> statement-breakpoint
INSERT INTO `invoice_receipt` (`entity_id`, `invoice_id`, `message_id`)
SELECT `entity_id`, `id`, `message_id` FROM `invoice` WHERE `entity_id` IS NOT NULL;

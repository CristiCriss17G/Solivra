PRAGMA defer_foreign_keys = ON;
--> statement-breakpoint
CREATE TABLE `uuid_v7_migration` (
	`old_id` text PRIMARY KEY NOT NULL,
	`new_id` text NOT NULL UNIQUE
);
--> statement-breakpoint
-- The first 48 bits are the migration time in milliseconds. Use fresh random bits
-- for the remaining fields, with the version and variant set according to RFC 9562.
WITH record_ids(id) AS (
	SELECT `id` FROM `anaf_entity`
	UNION SELECT `id` FROM `anaf_watch`
	UNION SELECT `id` FROM `invoice`
	UNION SELECT `invoice_id` FROM `invoice_receipt`
), lease_ids(id) AS (
	SELECT `run_id` FROM `anaf_entity`
	UNION SELECT `run_id` FROM `anaf_watch`
	UNION SELECT `refresh_lease` FROM `anaf_connection`
), old_ids(id) AS (
	SELECT id FROM record_ids UNION SELECT id FROM lease_ids
), clock(timestamp) AS (
	SELECT printf('%012x', CAST(strftime('%s', 'now') AS INTEGER) * 1000 + CAST(substr(strftime('%f', 'now'), 4, 3) AS INTEGER))
)
INSERT INTO `uuid_v7_migration` (`old_id`, `new_id`)
SELECT id,
	substr(timestamp, 1, 8) || '-' || substr(timestamp, 9, 4)
	|| '-7' || substr(lower(hex(randomblob(2))), 1, 3)
	|| '-' || substr('89ab', (random() & 3) + 1, 1) || substr(lower(hex(randomblob(2))), 1, 3)
	|| '-' || lower(hex(randomblob(6)))
FROM old_ids CROSS JOIN clock
WHERE id IS NOT NULL
	AND NOT (
		length(id) = 36 AND substr(id, 15, 1) = '7'
		AND lower(substr(id, 20, 1)) IN ('8', '9', 'a', 'b')
		AND substr(id, 9, 1) = '-' AND substr(id, 14, 1) = '-'
		AND substr(id, 19, 1) = '-' AND substr(id, 24, 1) = '-'
		AND length(replace(id, '-', '')) = 32 AND lower(replace(id, '-', '')) NOT GLOB '*[^0-9a-f]*'
	);
--> statement-breakpoint
UPDATE `anaf_entity` SET `id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_entity`.`id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `anaf_entity_pending_invoice` SET `entity_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_entity_pending_invoice`.`entity_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `invoice` SET `entity_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `invoice`.`entity_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `invoice_receipt` SET `entity_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `invoice_receipt`.`entity_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `anaf_watch` SET `id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_watch`.`id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `anaf_pending_invoice` SET `watch_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_pending_invoice`.`watch_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `invoice` SET `id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `invoice`.`id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `invoice_item` SET `invoice_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `invoice_item`.`invoice_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `invoice_receipt` SET `invoice_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `invoice_receipt`.`invoice_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `anaf_entity` SET `run_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_entity`.`run_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `anaf_watch` SET `run_id` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_watch`.`run_id` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
UPDATE `anaf_connection` SET `refresh_lease` = `uuid_v7_migration`.`new_id`
FROM `uuid_v7_migration` WHERE `anaf_connection`.`refresh_lease` = `uuid_v7_migration`.`old_id`;
--> statement-breakpoint
DROP TABLE `uuid_v7_migration`;

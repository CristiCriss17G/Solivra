CREATE TABLE `invoice_item` (
	`description` text,
	`invoice_id` text NOT NULL,
	`line_id` text,
	`name` text,
	`net_amount` text,
	`position` integer NOT NULL,
	`price_base_quantity` text,
	`quantity` text,
	`seller_code` text,
	`unit` text,
	`unit_price` text,
	`vat_rate` text,
	CONSTRAINT `invoice_item_pk` PRIMARY KEY(`invoice_id`, `position`),
	CONSTRAINT `fk_invoice_item_invoice_id_invoice_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoice`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `invoice` ADD `item_count` integer;
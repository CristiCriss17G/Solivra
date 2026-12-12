CREATE TABLE `account_invitation` (
	`email` text PRIMARY KEY,
	`expires_at` integer NOT NULL,
	`invited_by` text NOT NULL,
	`sent_at` integer NOT NULL,
	CONSTRAINT `fk_account_invitation_invited_by_user_id_fk` FOREIGN KEY (`invited_by`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `invoice_email_subscription` (
	`last_event` integer NOT NULL,
	`lease_id` text,
	`lease_until` integer,
	`locale` text NOT NULL,
	`user_id` text PRIMARY KEY,
	CONSTRAINT `fk_invoice_email_subscription_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `anaf_entity` ADD `deleting_at` integer;
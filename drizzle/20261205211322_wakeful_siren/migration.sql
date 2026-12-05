CREATE TABLE `anaf_authorization` (
	`client_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`session_id` text PRIMARY KEY,
	`state_hash` text NOT NULL,
	CONSTRAINT `fk_anaf_authorization_session_id_session_id_fk` FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `anaf_connection` (
	`client_id` text NOT NULL,
	`encrypted_tokens` text NOT NULL,
	`expires_at` integer NOT NULL,
	`user_id` text PRIMARY KEY,
	CONSTRAINT `fk_anaf_connection_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);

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
CREATE TABLE `anaf_authorization` (
	`client_id` text NOT NULL,
	`entity` text,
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
	`reconnect_required` integer DEFAULT false NOT NULL,
	`refresh_lease` text,
	`refresh_until` integer,
	`user_id` text PRIMARY KEY,
	CONSTRAINT `fk_anaf_connection_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `account` (
	`access_token` text,
	`access_token_expires_at` integer,
	`account_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`id` text PRIMARY KEY,
	`id_token` text,
	`password` text,
	`provider_id` text NOT NULL,
	`refresh_token` text,
	`refresh_token_expires_at` integer,
	`scope` text,
	`updated_at` integer NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `jwks` (
	`alg` text,
	`created_at` integer NOT NULL,
	`crv` text,
	`expires_at` integer,
	`id` text PRIMARY KEY,
	`private_key` text NOT NULL,
	`public_key` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_access_token` (
	`authorization_code_id` text,
	`client_id` text NOT NULL,
	`confirmation` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY,
	`reference_id` text,
	`refresh_id` text,
	`requested_user_info_claims` text,
	`resources` text,
	`revoked` integer,
	`scopes` text NOT NULL,
	`session_id` text,
	`token` text NOT NULL UNIQUE,
	`user_id` text,
	CONSTRAINT `fk_oauth_access_token_client_id_oauth_client_client_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_client`(`client_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauth_access_token_refresh_id_oauth_refresh_token_id_fk` FOREIGN KEY (`refresh_id`) REFERENCES `oauth_refresh_token`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauth_access_token_session_id_session_id_fk` FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_oauth_access_token_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `oauth_client` (
	`application_type` text,
	`backchannel_logout_session_required` integer,
	`backchannel_logout_uri` text,
	`client_credentials_scopes` text DEFAULT '[]',
	`client_discovery_id` text,
	`client_id` text NOT NULL UNIQUE,
	`client_secret` text,
	`contacts` text,
	`created_at` integer,
	`disabled` integer DEFAULT false,
	`dpop_bound_access_tokens` integer DEFAULT false,
	`enable_end_session` integer,
	`grant_types` text,
	`icon` text,
	`id` text PRIMARY KEY,
	`jwks` text,
	`jwks_uri` text,
	`metadata` text,
	`name` text,
	`policy` text,
	`post_logout_redirect_uris` text,
	`redirect_uris` text NOT NULL,
	`reference_id` text,
	`require_pkce` integer,
	`response_types` text,
	`scopes` text,
	`skip_consent` integer,
	`software_id` text,
	`software_statement` text,
	`software_version` text,
	`subject_type` text,
	`token_endpoint_auth_method` text,
	`tos` text,
	`updated_at` integer,
	`uri` text,
	`user_id` text,
	CONSTRAINT `fk_oauth_client_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `oauth_client_assertion` (
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE `oauth_client_resource` (
	`client_id` text NOT NULL,
	`created_at` integer,
	`id` text PRIMARY KEY,
	`metadata` text,
	`resource_id` text NOT NULL,
	CONSTRAINT `fk_oauth_client_resource_client_id_oauth_client_client_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_client`(`client_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauth_client_resource_resource_id_oauth_resource_identifier_fk` FOREIGN KEY (`resource_id`) REFERENCES `oauth_resource`(`identifier`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `oauth_consent` (
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY,
	`reference_id` text,
	`requested_user_info_claims` text,
	`resources` text,
	`scopes` text NOT NULL,
	`updated_at` integer NOT NULL,
	`user_id` text,
	CONSTRAINT `fk_oauth_consent_client_id_oauth_client_client_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_client`(`client_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauth_consent_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `oauth_refresh_token` (
	`authorization_code_id` text,
	`auth_time` integer,
	`client_id` text NOT NULL,
	`confirmation` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY,
	`reference_id` text,
	`requested_user_info_claims` text,
	`resources` text,
	`revoked` integer,
	`rotated_at` integer,
	`rotation_replay_expires_at` integer,
	`rotation_replay_response` text,
	`scopes` text NOT NULL,
	`session_id` text,
	`token` text NOT NULL UNIQUE,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_oauth_refresh_token_client_id_oauth_client_client_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_client`(`client_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauth_refresh_token_session_id_session_id_fk` FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_oauth_refresh_token_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `oauth_resource` (
	`access_token_ttl` integer,
	`allowed_scopes` text,
	`created_at` integer,
	`custom_claims` text,
	`disabled` integer DEFAULT false,
	`dpop_bound_access_tokens_required` integer DEFAULT false,
	`id` text PRIMARY KEY,
	`identifier` text NOT NULL UNIQUE,
	`metadata` text,
	`name` text NOT NULL,
	`policy_version` integer DEFAULT 1,
	`refresh_token_ttl` integer,
	`signing_algorithm` text,
	`signing_key_id` text,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `passkey` (
	`aaguid` text,
	`backed_up` integer NOT NULL,
	`counter` integer NOT NULL,
	`created_at` integer,
	`credential_id` text NOT NULL,
	`device_type` text NOT NULL,
	`id` text PRIMARY KEY,
	`name` text,
	`public_key` text NOT NULL,
	`transports` text,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_passkey_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`count` integer NOT NULL,
	`id` text PRIMARY KEY,
	`key` text NOT NULL UNIQUE,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `session` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY,
	`impersonated_by` text,
	`ip_address` text,
	`token` text NOT NULL UNIQUE,
	`updated_at` integer NOT NULL,
	`user_agent` text,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_session_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `user` (
	`approved_at` integer,
	`ban_expires` integer,
	`banned` integer DEFAULT false,
	`ban_reason` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`email` text NOT NULL UNIQUE,
	`email_verified` integer DEFAULT false NOT NULL,
	`id` text PRIMARY KEY,
	`image` text,
	`name` text NOT NULL,
	`role` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY,
	`identifier` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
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
CREATE TABLE `anaf_entity` (
	`address` text,
	`cif` text NOT NULL,
	`connection_user_id` text,
	`deleting_at` integer,
	`environment` text NOT NULL,
	`id` text PRIMARY KEY,
	`initial_scan_complete` integer DEFAULT false NOT NULL,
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
	`notify` integer DEFAULT false NOT NULL,
	CONSTRAINT `anaf_entity_pending_invoice_pk` PRIMARY KEY(`entity_id`, `message_id`),
	CONSTRAINT `fk_anaf_entity_pending_invoice_entity_id_anaf_entity_id_fk` FOREIGN KEY (`entity_id`) REFERENCES `anaf_entity`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `invoice_api_grant` (
	`client_id` text NOT NULL,
	`entity_id` text NOT NULL,
	CONSTRAINT `invoice_api_grant_pk` PRIMARY KEY(`client_id`, `entity_id`),
	CONSTRAINT `fk_invoice_api_grant_client_id_oauth_client_client_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_client`(`client_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_invoice_api_grant_entity_id_anaf_entity_id_fk` FOREIGN KEY (`entity_id`) REFERENCES `anaf_entity`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `invoice_mcp_grant` (
	`client_id` text NOT NULL,
	`entity_id` text NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `invoice_mcp_grant_pk` PRIMARY KEY(`client_id`, `user_id`, `entity_id`),
	CONSTRAINT `fk_invoice_mcp_grant_client_id_oauth_client_client_id_fk` FOREIGN KEY (`client_id`) REFERENCES `oauth_client`(`client_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_invoice_mcp_grant_entity_id_anaf_entity_id_fk` FOREIGN KEY (`entity_id`) REFERENCES `anaf_entity`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_invoice_mcp_grant_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `invoice` (
	`accepted_at` integer,
	`archive_key` text NOT NULL,
	`cif` text NOT NULL,
	`currency` text NOT NULL,
	`customer_cif` text,
	`customer_name` text,
	`direction` text NOT NULL,
	`entity_id` text,
	`environment` text NOT NULL,
	`expires_at` integer,
	`id` text PRIMARY KEY,
	`issue_date` text NOT NULL,
	`item_count` integer,
	`message_id` text NOT NULL,
	`number` text NOT NULL,
	`supplier_cif` text,
	`supplier_name` text,
	`total` text NOT NULL,
	`user_id` text NOT NULL,
	CONSTRAINT `fk_invoice_entity_id_anaf_entity_id_fk` FOREIGN KEY (`entity_id`) REFERENCES `anaf_entity`(`id`),
	CONSTRAINT `fk_invoice_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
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
CREATE UNIQUE INDEX `anaf_watch_scope_idx` ON `anaf_watch` (`user_id`,`environment`,`cif`);--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_clientId_idx` ON `oauth_access_token` (`client_id`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_sessionId_idx` ON `oauth_access_token` (`session_id`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_userId_idx` ON `oauth_access_token` (`user_id`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_authorizationCodeId_idx` ON `oauth_access_token` (`authorization_code_id`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_refreshId_idx` ON `oauth_access_token` (`refresh_id`);--> statement-breakpoint
CREATE INDEX `oauthClient_userId_idx` ON `oauth_client` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `oauthClientResource_clientId_resourceId_uidx` ON `oauth_client_resource` (`client_id`,`resource_id`);--> statement-breakpoint
CREATE INDEX `oauthClientResource_clientId_idx` ON `oauth_client_resource` (`client_id`);--> statement-breakpoint
CREATE INDEX `oauthClientResource_resourceId_idx` ON `oauth_client_resource` (`resource_id`);--> statement-breakpoint
CREATE INDEX `oauthConsent_clientId_idx` ON `oauth_consent` (`client_id`);--> statement-breakpoint
CREATE INDEX `oauthConsent_userId_idx` ON `oauth_consent` (`user_id`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_clientId_idx` ON `oauth_refresh_token` (`client_id`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_sessionId_idx` ON `oauth_refresh_token` (`session_id`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_userId_idx` ON `oauth_refresh_token` (`user_id`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_authorizationCodeId_idx` ON `oauth_refresh_token` (`authorization_code_id`);--> statement-breakpoint
CREATE INDEX `passkey_userId_idx` ON `passkey` (`user_id`);--> statement-breakpoint
CREATE INDEX `passkey_credentialID_idx` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE UNIQUE INDEX `anaf_entity_scope_idx` ON `anaf_entity` (`environment`,`cif`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_source_idx` ON `invoice` (`user_id`,`environment`,`cif`,`message_id`) WHERE ("invoice"."entity_id" is null);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_entity_source_idx` ON `invoice` (`entity_id`,`message_id`);--> statement-breakpoint
CREATE INDEX `invoice_review_expiry_idx` ON `invoice` (`expires_at`) WHERE ("invoice"."accepted_at" is null);--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_receipt_id_idx` ON `invoice_receipt` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `invoice_receipt_cleanup_idx` ON `invoice_receipt` (`invoice_id`) WHERE ("invoice_receipt"."archive_key" is not null);--> statement-breakpoint
CREATE INDEX `push_invoice_event_created_idx` ON `push_invoice_event` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `push_invoice_event_invoice_idx` ON `push_invoice_event` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `push_subscription_user_idx` ON `push_subscription` (`user_id`);
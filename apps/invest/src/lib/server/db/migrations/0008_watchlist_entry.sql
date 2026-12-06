CREATE TABLE `watchlist_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`security_id` text NOT NULL,
	`target_price` text,
	`target_price_date` text,
	`note` text,
	`added_date` text NOT NULL,
	`baseline_date` text,
	`baseline_close` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`security_id`) REFERENCES `security`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `watchlist_entry_user_security_idx` ON `watchlist_entry` (`user_id`,`security_id`);--> statement-breakpoint
CREATE INDEX `watchlist_entry_security_id_idx` ON `watchlist_entry` (`security_id`);
CREATE TABLE `alert` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`security_id` text NOT NULL,
	`direction` text NOT NULL,
	`price` text NOT NULL,
	`price_date` text NOT NULL,
	`state` text NOT NULL,
	`last_checked_date` text,
	`fired_date` text,
	`fired_close` text,
	`fired_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`security_id`) REFERENCES `security`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `alert_user_id_idx` ON `alert` (`user_id`);--> statement-breakpoint
CREATE INDEX `alert_state_idx` ON `alert` (`state`,`security_id`);
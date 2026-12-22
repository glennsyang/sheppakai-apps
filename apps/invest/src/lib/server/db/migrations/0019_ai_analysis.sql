CREATE TABLE `ai_analysis` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`watchlist_entry_id` text NOT NULL,
	`day` text NOT NULL,
	`created_at` integer NOT NULL,
	`stance` text NOT NULL,
	`confidence` text NOT NULL,
	`summary` text NOT NULL,
	`reasons_for` text NOT NULL,
	`reasons_against` text NOT NULL,
	`target_price_view` text NOT NULL,
	`what_would_change_this` text NOT NULL,
	`sources` text NOT NULL,
	`close` text,
	`close_date` text,
	`target_price` text,
	`baseline_close` text,
	`model` text NOT NULL,
	`prompt_version` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`watchlist_entry_id`) REFERENCES `watchlist_entry`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ai_analysis_entry_created_idx` ON `ai_analysis` (`watchlist_entry_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ai_analysis_user_day_idx` ON `ai_analysis` (`user_id`,`day`);
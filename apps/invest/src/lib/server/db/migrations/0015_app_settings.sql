CREATE TABLE `app_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`market_data_providers` text,
	`eodhd_daily_call_limit` integer,
	`alpha_vantage_daily_call_limit` integer,
	`max_tracked_securities` integer,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);

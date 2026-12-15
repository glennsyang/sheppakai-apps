PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_provider_call_count` (
	`provider` text NOT NULL,
	`day` text NOT NULL,
	`calls` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`provider`, `day`)
);
--> statement-breakpoint
-- Hand-edited: drizzle-kit selects "provider" from the old table, which has none. Every call
-- counted before providers were counted apart was EODHD's.
INSERT INTO `__new_provider_call_count`("provider", "day", "calls") SELECT 'eodhd', "day", "calls" FROM `provider_call_count`;--> statement-breakpoint
DROP TABLE `provider_call_count`;--> statement-breakpoint
ALTER TABLE `__new_provider_call_count` RENAME TO `provider_call_count`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `daily_update_run` ADD `failures` text DEFAULT '[]' NOT NULL;
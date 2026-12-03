CREATE TABLE `provider_call_count` (
	`day` text PRIMARY KEY NOT NULL,
	`calls` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `security` (
	`id` text PRIMARY KEY NOT NULL,
	`ticker` text NOT NULL,
	`market` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`currency` text NOT NULL,
	`isin` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `security_ticker_market_idx` ON `security` (`ticker`,`market`);
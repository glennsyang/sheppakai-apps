CREATE TABLE `brokerage_account_link` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`brokerage` text NOT NULL,
	`external_account_id` text NOT NULL,
	`account_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `investment_account`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brokerage_account_link_external_idx` ON `brokerage_account_link` (`user_id`,`brokerage`,`external_account_id`);--> statement-breakpoint
CREATE INDEX `brokerage_account_link_account_id_idx` ON `brokerage_account_link` (`account_id`);
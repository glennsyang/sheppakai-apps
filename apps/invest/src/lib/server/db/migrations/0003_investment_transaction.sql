CREATE TABLE `investment_transaction` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`account_id` text NOT NULL,
	`security_id` text NOT NULL,
	`type` text NOT NULL,
	`date` text NOT NULL,
	`entry_order` integer NOT NULL,
	`quantity` text NOT NULL,
	`price` text NOT NULL,
	`commission` text DEFAULT '0' NOT NULL,
	`fx_rate` text NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `investment_account`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`security_id`) REFERENCES `security`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `investment_transaction_user_id_idx` ON `investment_transaction` (`user_id`);--> statement-breakpoint
CREATE INDEX `investment_transaction_account_id_idx` ON `investment_transaction` (`account_id`);--> statement-breakpoint
CREATE INDEX `investment_transaction_security_id_idx` ON `investment_transaction` (`security_id`);
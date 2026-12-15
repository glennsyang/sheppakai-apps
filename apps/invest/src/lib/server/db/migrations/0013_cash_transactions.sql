PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_investment_transaction` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`account_id` text NOT NULL,
	`security_id` text,
	`type` text NOT NULL,
	`date` text NOT NULL,
	`entry_order` integer NOT NULL,
	`quantity` text NOT NULL,
	`price` text NOT NULL,
	`commission` text DEFAULT '0' NOT NULL,
	`amount` text DEFAULT '0' NOT NULL,
	`withholding_tax` text DEFAULT '0' NOT NULL,
	`fx_rate` text NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `investment_account`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`security_id`) REFERENCES `security`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_investment_transaction`("id", "user_id", "account_id", "security_id", "type", "date", "entry_order", "quantity", "price", "commission", "amount", "withholding_tax", "fx_rate", "note", "created_at", "updated_at") SELECT "id", "user_id", "account_id", "security_id", "type", "date", "entry_order", "quantity", "price", "commission", "amount", "withholding_tax", "fx_rate", "note", "created_at", "updated_at" FROM `investment_transaction`;--> statement-breakpoint
DROP TABLE `investment_transaction`;--> statement-breakpoint
ALTER TABLE `__new_investment_transaction` RENAME TO `investment_transaction`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `investment_transaction_user_id_idx` ON `investment_transaction` (`user_id`);--> statement-breakpoint
CREATE INDEX `investment_transaction_account_id_idx` ON `investment_transaction` (`account_id`);--> statement-breakpoint
CREATE INDEX `investment_transaction_security_id_idx` ON `investment_transaction` (`security_id`);
ALTER TABLE `investment_transaction` ADD `amount` text DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE `investment_transaction` ADD `withholding_tax` text DEFAULT '0' NOT NULL;
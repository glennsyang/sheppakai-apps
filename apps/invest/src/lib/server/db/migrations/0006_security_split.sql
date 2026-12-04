CREATE TABLE `security_split` (
	`id` text PRIMARY KEY NOT NULL,
	`security_id` text NOT NULL,
	`ex_date` text NOT NULL,
	`numerator` text NOT NULL,
	`denominator` text NOT NULL,
	`source` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`security_id`) REFERENCES `security`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `security_split_security_id_idx` ON `security_split` (`security_id`,`ex_date`);
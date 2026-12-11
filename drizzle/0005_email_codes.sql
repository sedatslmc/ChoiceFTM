ALTER TABLE `users` ADD `email_verified` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `code_hash` text;--> statement-breakpoint
ALTER TABLE `users` ADD `code_purpose` text;--> statement-breakpoint
ALTER TABLE `users` ADD `code_expires` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `code_attempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `code_sent_at` integer;
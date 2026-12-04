ALTER TABLE `modules` ADD `co_teacher_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `school_years` DROP COLUMN `registration_start`;--> statement-breakpoint
ALTER TABLE `school_years` DROP COLUMN `registration_end`;
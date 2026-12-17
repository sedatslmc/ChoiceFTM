CREATE TABLE `class_lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`school_year_id` text NOT NULL,
	`class_name` text NOT NULL,
	`weekday` integer NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`subject` text DEFAULT 'Unterricht' NOT NULL,
	`teacher_id` text,
	FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `class_lessons_class_idx` ON `class_lessons` (`school_year_id`,`class_name`);
--> statement-breakpoint
CREATE INDEX `class_lessons_teacher_idx` ON `class_lessons` (`teacher_id`);

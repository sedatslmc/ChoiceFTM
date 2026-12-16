CREATE TABLE `class_history` (
	`student_id` text NOT NULL,
	`school_year_id` text NOT NULL,
	`class_name` text NOT NULL,
	PRIMARY KEY(`student_id`, `school_year_id`),
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `class_history_year_idx` ON `class_history` (`school_year_id`,`class_name`);--> statement-breakpoint
INSERT INTO `class_history` (`student_id`, `school_year_id`, `class_name`)
  SELECT u.`id`, y.`id`, u.`class_name` FROM `users` u, `school_years` y
  WHERE y.`active` = 1 AND u.`role` = 'STUDENT' AND u.`class_name` IS NOT NULL;

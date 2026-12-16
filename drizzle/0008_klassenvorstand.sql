CREATE TABLE `class_heads` (
	`class_name` text PRIMARY KEY NOT NULL,
	`teacher_id` text NOT NULL,
	FOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `class_heads_teacher_idx` ON `class_heads` (`teacher_id`);
ALTER TABLE `modules` ADD `kind` text DEFAULT 'FACH' NOT NULL;
--> statement-breakpoint
DROP TABLE IF EXISTS `class_lessons`;

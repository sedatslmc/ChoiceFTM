ALTER TABLE `categories` ADD `icon` text DEFAULT 'sparkles' NOT NULL;--> statement-breakpoint
ALTER TABLE `categories` ADD `color` text DEFAULT 'slate' NOT NULL;--> statement-breakpoint
ALTER TABLE `modules` ADD `icon` text;--> statement-breakpoint
UPDATE `categories` SET `icon` = 'graduation-cap', `color` = 'blue' WHERE `key` = 'NACHHILFE';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'heart-pulse', `color` = 'red' WHERE `key` = 'GESUNDHEIT';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'dumbbell', `color` = 'orange' WHERE `key` = 'SPORT';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'palette', `color` = 'pink' WHERE `key` = 'KREATIV';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'cpu', `color` = 'violet' WHERE `key` = 'TECHNIK';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'languages', `color` = 'teal' WHERE `key` = 'SPRACHEN';

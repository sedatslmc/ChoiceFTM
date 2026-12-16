ALTER TABLE `class_history` ADD `cohort` text;--> statement-breakpoint
ALTER TABLE `school_years` ADD `promoted_at` integer;--> statement-breakpoint
UPDATE `class_history` SET `cohort` = (
  SELECT printf('%02d', (CAST(substr(y.`end_date`, 1, 4) AS INTEGER) - (CAST(substr(`class_history`.`class_name`, 1, 1) AS INTEGER) - 3)) % 100)
  FROM `school_years` y WHERE y.`id` = `class_history`.`school_year_id`
) WHERE substr(`class_name`, 1, 1) BETWEEN '0' AND '9';

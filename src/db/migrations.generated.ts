// Automatisch erzeugt von scripts/bundle-migrations.ts – nicht von Hand bearbeiten.
export const MIGRATIONS: { name: string; sql: string }[] = [
  {
    "name": "0000_init.sql",
    "sql": "CREATE TABLE `attendances` (\n\t`session_id` text NOT NULL,\n\t`student_id` text NOT NULL,\n\t`present` integer NOT NULL,\n\t`recorded_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,\n\tPRIMARY KEY(`session_id`, `student_id`),\n\tFOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `attendances_student_idx` ON `attendances` (`student_id`);--> statement-breakpoint\nCREATE TABLE `enrollments` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`student_id` text NOT NULL,\n\t`module_id` text NOT NULL,\n\t`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,\n\tFOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`module_id`) REFERENCES `modules`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `enrollments_student_module_uq` ON `enrollments` (`student_id`,`module_id`);--> statement-breakpoint\nCREATE INDEX `enrollments_module_idx` ON `enrollments` (`module_id`);--> statement-breakpoint\nCREATE TABLE `modules` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`number` integer NOT NULL,\n\t`school_year_id` text NOT NULL,\n\t`teacher_id` text NOT NULL,\n\t`title` text NOT NULL,\n\t`description` text DEFAULT '' NOT NULL,\n\t`partner` text,\n\t`contact` text,\n\t`location` text DEFAULT '' NOT NULL,\n\t`start_date` text NOT NULL,\n\t`end_date` text NOT NULL,\n\t`schedule` text DEFAULT 'WEEKLY' NOT NULL,\n\t`min_participants` integer DEFAULT 6 NOT NULL,\n\t`max_participants` integer DEFAULT 36 NOT NULL,\n\t`cost_cents` integer,\n\t`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,\n\tFOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON UPDATE no action ON DELETE no action,\n\tFOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `modules_number_unique` ON `modules` (`number`);--> statement-breakpoint\nCREATE INDEX `modules_year_idx` ON `modules` (`school_year_id`);--> statement-breakpoint\nCREATE INDEX `modules_teacher_idx` ON `modules` (`teacher_id`);--> statement-breakpoint\nCREATE TABLE `school_years` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`start_date` text NOT NULL,\n\t`end_date` text NOT NULL,\n\t`target_hours` integer DEFAULT 175 NOT NULL,\n\t`registration_start` integer,\n\t`registration_end` integer,\n\t`active` integer DEFAULT false NOT NULL\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `school_years_name_unique` ON `school_years` (`name`);--> statement-breakpoint\nCREATE TABLE `sessions` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`module_id` text NOT NULL,\n\t`starts_at` integer NOT NULL,\n\t`duration_minutes` integer NOT NULL,\n\tFOREIGN KEY (`module_id`) REFERENCES `modules`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `sessions_module_idx` ON `sessions` (`module_id`,`starts_at`);--> statement-breakpoint\nCREATE TABLE `users` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`email` text NOT NULL,\n\t`first_name` text NOT NULL,\n\t`last_name` text NOT NULL,\n\t`role` text NOT NULL,\n\t`class_name` text,\n\t`password_hash` text NOT NULL,\n\t`login_key` text NOT NULL,\n\t`failed_logins` integer DEFAULT 0 NOT NULL,\n\t`locked_until` integer,\n\t`active` integer DEFAULT true NOT NULL,\n\t`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint\nCREATE INDEX `users_role_idx` ON `users` (`role`,`last_name`);"
  },
  {
    "name": "0001_semester.sql",
    "sql": "ALTER TABLE `modules` ADD `registration_start` integer;--> statement-breakpoint\nALTER TABLE `modules` ADD `registration_end` integer;--> statement-breakpoint\nALTER TABLE `school_years` ADD `semester2_start` text;"
  },
  {
    "name": "0002_semester_coteacher.sql",
    "sql": "ALTER TABLE `modules` ADD `co_teacher_id` text REFERENCES users(id);--> statement-breakpoint\nALTER TABLE `school_years` DROP COLUMN `registration_start`;--> statement-breakpoint\nALTER TABLE `school_years` DROP COLUMN `registration_end`;"
  },
  {
    "name": "0003_klassen.sql",
    "sql": "ALTER TABLE `school_years` ADD `classes` text;"
  },
  {
    "name": "0004_kategorie.sql",
    "sql": "ALTER TABLE `modules` ADD `category` text DEFAULT 'SONSTIGES' NOT NULL;--> statement-breakpoint\nUPDATE `modules` SET `category` = 'NACHHILFE' WHERE `title` LIKE '%Nachhilfe%' OR `title` LIKE '%Lernhilfe%' OR `title` LIKE '%Förderkurs%';--> statement-breakpoint\nUPDATE `modules` SET `category` = 'GESUNDHEIT' WHERE `category` = 'SONSTIGES' AND (`title` LIKE '%Erste Hilfe%' OR `title` LIKE '%Erste-Hilfe%' OR `title` LIKE '%Gesundheit%');--> statement-breakpoint\nUPDATE `modules` SET `category` = 'SPORT' WHERE `category` = 'SONSTIGES' AND (`title` LIKE '%Fußball%' OR `title` LIKE '%ball%' OR `title` LIKE '%Klettern%' OR `title` LIKE '%Ski%' OR `title` LIKE '%Sport%' OR `title` LIKE '%Schwimm%' OR `title` LIKE '%Laufen%');--> statement-breakpoint\nUPDATE `modules` SET `category` = 'KREATIV' WHERE `category` = 'SONSTIGES' AND (`title` LIKE '%Chor%' OR `title` LIKE '%Theater%' OR `title` LIKE '%Musical%' OR `title` LIKE '%Foto%' OR `title` LIKE '%Kunst%' OR `title` LIKE '%Musik%' OR `title` LIKE '%Band%');--> statement-breakpoint\nUPDATE `modules` SET `category` = 'TECHNIK' WHERE `category` = 'SONSTIGES' AND (`title` LIKE '%Robotik%' OR `title` LIKE '%3D%' OR `title` LIKE '%Cyber%' OR `title` LIKE '%Web%' OR `title` LIKE '%Programm%' OR `title` LIKE '%CAD%' OR `title` LIKE '%Informatik%' OR `title` LIKE '%Elektronik%');--> statement-breakpoint\nUPDATE `modules` SET `category` = 'SPRACHEN' WHERE `category` = 'SONSTIGES' AND (`title` LIKE '%English%' OR `title` LIKE '%Englisch%' OR `title` LIKE '%Französisch%' OR `title` LIKE '%Spanisch%' OR `title` LIKE '%Italienisch%' OR `title` LIKE '%Debating%' OR `title` LIKE '%Sprach%');\n"
  },
  {
    "name": "0005_email_codes.sql",
    "sql": "ALTER TABLE `users` ADD `email_verified` integer DEFAULT true NOT NULL;--> statement-breakpoint\nALTER TABLE `users` ADD `code_hash` text;--> statement-breakpoint\nALTER TABLE `users` ADD `code_purpose` text;--> statement-breakpoint\nALTER TABLE `users` ADD `code_expires` integer;--> statement-breakpoint\nALTER TABLE `users` ADD `code_attempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint\nALTER TABLE `users` ADD `code_sent_at` integer;"
  },
  {
    "name": "0006_anmeldelimit.sql",
    "sql": "ALTER TABLE `school_years` ADD `max_parallel_modules` integer DEFAULT 4 NOT NULL;"
  },
  {
    "name": "0007_tutorial.sql",
    "sql": "ALTER TABLE `users` ADD `tutorial_done_at` integer;"
  },
  {
    "name": "0008_klassenvorstand.sql",
    "sql": "CREATE TABLE `class_heads` (\n\t`class_name` text PRIMARY KEY NOT NULL,\n\t`teacher_id` text NOT NULL,\n\tFOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `class_heads_teacher_idx` ON `class_heads` (`teacher_id`);"
  },
  {
    "name": "0009_demo_anwesenheit.sql",
    "sql": "ALTER TABLE `attendances` ADD `simulated` integer DEFAULT false NOT NULL;"
  },
  {
    "name": "0009_klassenhistorie.sql",
    "sql": "CREATE TABLE `class_history` (\n\t`student_id` text NOT NULL,\n\t`school_year_id` text NOT NULL,\n\t`class_name` text NOT NULL,\n\tPRIMARY KEY(`student_id`, `school_year_id`),\n\tFOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `class_history_year_idx` ON `class_history` (`school_year_id`,`class_name`);--> statement-breakpoint\nINSERT INTO `class_history` (`student_id`, `school_year_id`, `class_name`)\n  SELECT u.`id`, y.`id`, u.`class_name` FROM `users` u, `school_years` y\n  WHERE y.`active` = 1 AND u.`role` = 'STUDENT' AND u.`class_name` IS NOT NULL;\n"
  },
  {
    "name": "0010_jahrgang.sql",
    "sql": "ALTER TABLE `class_history` ADD `cohort` text;--> statement-breakpoint\nALTER TABLE `school_years` ADD `promoted_at` integer;--> statement-breakpoint\nUPDATE `class_history` SET `cohort` = (\n  SELECT printf('%02d', (CAST(substr(y.`end_date`, 1, 4) AS INTEGER) - (CAST(substr(`class_history`.`class_name`, 1, 1) AS INTEGER) - 3)) % 100)\n  FROM `school_years` y WHERE y.`id` = `class_history`.`school_year_id`\n) WHERE substr(`class_name`, 1, 1) BETWEEN '0' AND '9';\n"
  },
  {
    "name": "0011_kategorien.sql",
    "sql": "CREATE TABLE `categories` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`label` text NOT NULL,\n\t`sort` integer DEFAULT 0 NOT NULL,\n\t`highlight` integer DEFAULT false NOT NULL\n);\n--> statement-breakpoint\nINSERT OR IGNORE INTO `categories` (`key`, `label`, `sort`, `highlight`) VALUES\n\t('NACHHILFE', 'Nachhilfe', 1, 1),\n\t('GESUNDHEIT', 'Erste Hilfe & Gesundheit', 2, 0),\n\t('SPORT', 'Sport', 3, 0),\n\t('KREATIV', 'Kunst, Musik & Theater', 4, 0),\n\t('TECHNIK', 'Technik & Informatik', 5, 0),\n\t('SPRACHEN', 'Sprachen', 6, 0),\n\t('SONSTIGES', 'Sonstiges', 7, 0);\n"
  },
  {
    "name": "0012_icons.sql",
    "sql": "ALTER TABLE `categories` ADD `icon` text DEFAULT 'sparkles' NOT NULL;--> statement-breakpoint\nALTER TABLE `categories` ADD `color` text DEFAULT 'slate' NOT NULL;--> statement-breakpoint\nALTER TABLE `modules` ADD `icon` text;--> statement-breakpoint\nUPDATE `categories` SET `icon` = 'graduation-cap', `color` = 'blue' WHERE `key` = 'NACHHILFE';--> statement-breakpoint\nUPDATE `categories` SET `icon` = 'heart-pulse', `color` = 'red' WHERE `key` = 'GESUNDHEIT';--> statement-breakpoint\nUPDATE `categories` SET `icon` = 'dumbbell', `color` = 'green' WHERE `key` = 'SPORT';--> statement-breakpoint\nUPDATE `categories` SET `icon` = 'palette', `color` = 'violet' WHERE `key` = 'KREATIV';--> statement-breakpoint\nUPDATE `categories` SET `icon` = 'cpu', `color` = 'teal' WHERE `key` = 'TECHNIK';--> statement-breakpoint\nUPDATE `categories` SET `icon` = 'languages', `color` = 'orange' WHERE `key` = 'SPRACHEN';\n"
  },
  {
    "name": "0012_klassenstufen.sql",
    "sql": "ALTER TABLE `modules` ADD `grades` text;"
  },
  {
    "name": "0013_unterricht.sql",
    "sql": "CREATE TABLE `class_lessons` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`school_year_id` text NOT NULL,\n\t`class_name` text NOT NULL,\n\t`weekday` integer NOT NULL,\n\t`starts_at` text NOT NULL,\n\t`ends_at` text NOT NULL,\n\t`subject` text DEFAULT 'Unterricht' NOT NULL,\n\t`teacher_id` text,\n\tFOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null\n);\n--> statement-breakpoint\nCREATE INDEX `class_lessons_class_idx` ON `class_lessons` (`school_year_id`,`class_name`);\n--> statement-breakpoint\nCREATE INDEX `class_lessons_teacher_idx` ON `class_lessons` (`teacher_id`);\n"
  },
  {
    "name": "0014_modulart.sql",
    "sql": "ALTER TABLE `modules` ADD `kind` text DEFAULT 'FACH' NOT NULL;\n--> statement-breakpoint\nDROP TABLE IF EXISTS `class_lessons`;\n"
  }
];

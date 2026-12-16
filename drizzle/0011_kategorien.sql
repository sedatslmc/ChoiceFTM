CREATE TABLE `categories` (
	`key` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`highlight` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `categories` (`key`, `label`, `sort`, `highlight`) VALUES
	('NACHHILFE', 'Nachhilfe', 1, 1),
	('GESUNDHEIT', 'Erste Hilfe & Gesundheit', 2, 0),
	('SPORT', 'Sport', 3, 0),
	('KREATIV', 'Kunst, Musik & Theater', 4, 0),
	('TECHNIK', 'Technik & Informatik', 5, 0),
	('SPRACHEN', 'Sprachen', 6, 0),
	('SONSTIGES', 'Sonstiges', 7, 0);

-- Datenstand: zählt bei jeder Änderung hoch. Teure Auswertungen (Stunden je Schüler, Modulliste)
-- werden pro Worker zwischengespeichert, solange sich der Datenstand nicht ändert (src/lib/memo.ts).
CREATE TABLE IF NOT EXISTS `data_version` (`id` integer PRIMARY KEY NOT NULL, `v` integer NOT NULL);
--> statement-breakpoint
INSERT OR IGNORE INTO `data_version` (`id`, `v`) VALUES (1, 0);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_attendances_ins` AFTER INSERT ON `attendances` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_attendances_upd` AFTER UPDATE ON `attendances` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_attendances_del` AFTER DELETE ON `attendances` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_categories_ins` AFTER INSERT ON `categories` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_categories_upd` AFTER UPDATE ON `categories` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_categories_del` AFTER DELETE ON `categories` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_class_heads_ins` AFTER INSERT ON `class_heads` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_class_heads_upd` AFTER UPDATE ON `class_heads` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_class_heads_del` AFTER DELETE ON `class_heads` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_class_history_ins` AFTER INSERT ON `class_history` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_class_history_upd` AFTER UPDATE ON `class_history` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_class_history_del` AFTER DELETE ON `class_history` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_enrollments_ins` AFTER INSERT ON `enrollments` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_enrollments_upd` AFTER UPDATE ON `enrollments` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_enrollments_del` AFTER DELETE ON `enrollments` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_module_teachers_ins` AFTER INSERT ON `module_teachers` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_module_teachers_upd` AFTER UPDATE ON `module_teachers` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_module_teachers_del` AFTER DELETE ON `module_teachers` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_modules_ins` AFTER INSERT ON `modules` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_modules_upd` AFTER UPDATE ON `modules` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_modules_del` AFTER DELETE ON `modules` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_rooms_ins` AFTER INSERT ON `rooms` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_rooms_upd` AFTER UPDATE ON `rooms` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_rooms_del` AFTER DELETE ON `rooms` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_school_years_ins` AFTER INSERT ON `school_years` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_school_years_upd` AFTER UPDATE ON `school_years` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_school_years_del` AFTER DELETE ON `school_years` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_sessions_ins` AFTER INSERT ON `sessions` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_sessions_upd` AFTER UPDATE ON `sessions` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_sessions_del` AFTER DELETE ON `sessions` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_users_ins` AFTER INSERT ON `users` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_users_del` AFTER DELETE ON `users` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `dv_users_upd` AFTER UPDATE OF `first_name`, `last_name`, `email`, `role`, `class_name`, `active`, `short_code` ON `users` BEGIN UPDATE `data_version` SET `v` = `v` + 1 WHERE `id` = 1; END;
--> statement-breakpoint
-- Nächste Termine in zeitlicher Reihenfolge finden, ohne alle Termine zu lesen.
CREATE INDEX IF NOT EXISTS `sessions_starts_idx` ON `sessions` (`starts_at`);

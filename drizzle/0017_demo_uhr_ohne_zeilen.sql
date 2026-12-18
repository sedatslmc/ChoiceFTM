-- Demo-Uhr: Simulierte Anwesenheit wird nur noch berechnet, nicht mehr gespeichert (spart D1-Kontingent).
DELETE FROM `attendances` WHERE `simulated` = 1;

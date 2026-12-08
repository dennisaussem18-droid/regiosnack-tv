# RegioSnack – Abholung und Zahlung am Truck

Separate Version unter `bestellen/live/`; der bisherige Testshop und der TV bleiben unverändert. Ohne Firebase-Konfiguration und Rechtstexte ist der Checkout deaktiviert.

- `index.html`: Speisekarte, Warenkorb, Abholwunsch +15/+30/+45 Minuten, Abholnummer nach bestätigtem Datenbankschreiben, Status. Keine Onlinezahlung, kein Name, keine E-Mail oder Telefonnummer vom Kunden. 
- `verwaltung.html`: Separate Google-Anmeldung für Dennis, Eingang mit derselben Nummer und Positionen, angenommen → abholbereit → abgeholt, Zeitfenster und Pausentaste.
- `database.rules.json`: Nur anonym angemeldete Kunden können eine neue erlaubte Bestellung im offenen Zeitfenster schreiben; sie können nur ihre eigene, bekannte Bestellnummer lesen. Kein öffentlich lesbarer Bestelleingang. Die Betreiberliste ist auf die privat konfigurierte Firebase-UID des verifizierten Google-Kontos beschränkt. Keine Preise im Client-Auftrag, keine nachträgliche Änderung der Positionen durch Kunden.
- `rules.smoke.mjs`: Firebase-Emulatortests für zwei getrennte Kunden, fremden und berechtigten Betreiber, pausierte Annahme, erlaubte Artikel und Mengen, eindeutige Nummer und Statuswechsel.

## Vor dem Start

1. Im separaten Projekt `regiosnack-bestellsystem` die Realtime Database und Google-/anonyme Anmeldung bestätigen. Die GitHub-Pages-Domain in Firebase Authentication als zugelassene Domain ergänzen. Nur die offizielle öffentliche Web-App-Konfiguration nach `config.mjs` kopieren. Keine Secrets oder Dienstkontodateien übermitteln. Nach der ersten Anmeldung in Firebase Authentication die UID von Dennis’ Betreiberkonto kopieren und über die Firebase-Konsole privat als `pickupV1/private/staffUid` in der Realtime Database eintragen. Das Betreiberkonto muss mit Google angemeldet und verifiziert sein. Falls bereits Regeln vorhanden sind, zuerst sichern und prüfen, dann ausschließlich den Pfad `pickupV1` ergänzen. Niemals andere Firebase-Projekte überschreiben oder öffentliche Testregeln setzen.
2. Aktuelle Preise abgleichen (die Ausgangsdaten stammen aus dem Testshop). Pfand und tatsächlich angebotene Zahlungsmittel prüfen. Veröffentlichte Betreiberangaben und Datenschutzhinweise in `legal.mjs` verlinken; nur Produkte freigeben, deren Pflichtangaben Dennis anhand seiner Zutaten/Lieferantendaten bestätigt hat. Keinen unbekannten Allergeneintrag raten.
3. Je einen Test auf zwei separaten Geräten: Kunde bestellt, Verwaltung sieht dieselbe Nummer, Kunde sieht Status abholbereit. Anonymer Fremdzugriff muss scheitern. Erst danach öffentlich teilen. Betriebsregeln für Test-/Altdaten und Schutz vor Spam vor der öffentlichen Freigabe prüfen; die Betreiberin oder der Betreiber muss die Bestellannahme pausieren können.

# LineRacer · Auftrag für die Weiterentwicklung

Übertrage die Erkenntnisse aus der Rallye [Passregen](https://godmodeai2025.github.io/passregen/) auf das vorhandene Neonrennen. Der Fahrer soll bei hohem Tempo früh genug erkennen, wie die Straße nach der nächsten Bande weiterläuft. Erhalte das charakteristische Licht, den Rückspiegel, alle Fahrhilfen und die vorhandene Meisterschaft. Halte die Rennregeln, Strecken und Eingabefolge beim Bildvergleich konstant.

Richte die Oberfläche für Smartphone, Tablet und großen Bildschirm ein. Stelle den Griff zum Schild oder zur Bremse auch bei gleichzeitigem Lenken sicher. Ermögliche gemeinsames Fahren auf getrennten Geräten über einen privat geteilten Einladungslink. Erhalte die Möglichkeit, ohne Vermittlung über die WLAN-Codes zu spielen.

## Was aus den Fahrten bleibt

- Auf der Geraden kostet ein starrer Kamerawinkel Weitsicht. Bei höherem Tempo den Zielpunkt nach vorn setzen. Am Rand etwas zur Straßenmitte blicken, damit das vordere Bike und die Ausfahrt sichtbar bleiben.
- Die Kurvenanzeige aus derselben Strecke ableiten, auf der gefahren wird. Auf der Zielgeraden hinter dem letzten Ziel keinen neuen Abbiegehinweis anzeigen. Die Hinweise gelten für die Hände am Lenker, unabhängig von der Farbe der Lichtspuren.
- Nähe entsteht durch Kontakt zum Untergrund. Erst Spiegelung, Leuchtspur, Dunst und Kontrast der Ferne beurteilen. Den ursprünglichen Stil der Stadt erhalten.
- Schmale Ansichten brauchen eigene Positionen für Spiegel, Uhr, Karte und Lenkung. Die freie Fläche zwischen Bedientasten ist Teil des Sichtfelds. Bei zwei Fingern auf einer Taste endet der Befehl erst mit dem letzten Finger.
- Ein Link muss genau einem Platz zugeordnet sein. Erst den Namen aus dem geöffneten Spielkanal übernehmen. Vor dem Start sehen alle denselben Stand. Eine abgesagte Einladung und die Antwort aus einer alten Fassung dürfen kein neues Rennen starten.
- Ein erfolgreicher Beitritt ist nur der erste Schritt. Auf beiden Geräten fahren, pausieren, weiterfahren, die vollständige Wertung vergleichen und das Folgerennen öffnen. Einen ausgebuchten Raum mit sechs Profilen und gemischten Einladungswegen prüfen.

## Abnahme

Fahre eine vollständige Solo-Meisterschaftsrunde mit drei Umläufen. Halte zwölf Stellen in fünf Durchgängen fest, darunter Aufnahme und Einsatz der ersten Lichtmauer. Fünf Beobachtungen am Anfang, danach dreimal drei konkrete Verbesserungen und eine letzte Sichtung. Zeige dasselbe Bild vor und nach den Änderungen. Miss die Bildrate mit laufender Uhr. Prüfe mindestens 320 Pixel Breite, beide Ausrichtungen, Tablet und Desktop. Weise simulierte Eingaben und Netzgrenzen aus.

Die [Bildprüfung](RENNTEST.md) enthält den Vergleich und die [Architektur](ARCHITEKTUR.md) die Entscheidung über vorhandene Bibliotheken, Geräte und Spielverbindung. Die bisherigen Bildprompts bleiben in [Bilder.md](Bilder.md) erhalten.

## Grafik und Steuerung · 26. Dezember 2026

Fahre drei Runden zwischen Lichtmauern. Verwende Schild und Gegenstände im richtigen Moment und verteidige die Platzierung bis ins Ziel. Erhalte Regeln, Spielstände und vorhandene Spielarten. Nutze die bestehende Darstellung und Eingabesteuerung. Zeige die nächste Aktion vor dem Auslösen und gib nach der Eingabe eine sichtbare Rückmeldung. Erhalte die persönlichen Einladungen für bis zu fünf Gäste und die Verbindung über WLAN-Codes.

### Bedienung

W / S Gas und Bremse · A / D lenken · E Item · Leertaste Schild · P Pause

Das Bike beschleunigt selbst. Zum Richtungswechsel auf die andere Lenktaste gleiten. Mit dem zweiten Finger bremsen oder den Schild aktivieren.

### Was sich im Spiel gezeigt hat

Der Finger kann direkt von links nach rechts gleiten. Bremse und Schild bleiben dabei unabhängig gedrückt. Die Anzeige trennt ein bereites Item von einer bereits verbrauchten Aktion.

Reifenspuren und flache Reflexe strukturieren den Asphalt. Die Kamera im Hochformat zeigt mehr von der Kurve. Die schwächere Blendung lässt neben den Neonflächen die Spur erkennen.

### Wiederholbare Prüfung

Prüfe auch das Querformat mit der Safari-Leiste und dem Displayausschnitt auf beiden Seiten. Die Pause-Taste und das Pausenmenü beachten den seitlichen Schutzrand. Bei eingeschaltetem Spiegel und 59 Pixeln seitlichem Schutzrand müssen alle Ziffern der Rennzeit links neben der Pause stehen. Auch bei Tempo 130 darf die Karte keinen Teil des Tachos verdecken. Im flachen Querformat steht das Impressum oben zwischen Marke und Tasten. Die untere Leiste fängt dort keine Eingaben für Einstellungen oder Hauptmenü ab.

Eine Kurve anbremsen, bei gehaltener Bremse die Lenkseite wechseln und den zweiten Kontakt abbrechen. Über drei Runden bis zur Wertung fahren. Im Duell eine Pause auf beiden Seiten prüfen.

Für die Browserprüfungen in einem zweiten Terminal die Vorschau mit `npm start` öffnen. Die Einladung bleibt in der Testsitzung.

Mit eingerichteter Testumgebung laufen `npm test`, `npm run test:bild`, `npm run test:wlan`, `npm run test:online`. Die [Architektur](ARCHITEKTUR.md) nennt die verwendeten Bausteine und die Grenzen der Prüfung.

### Bildvergleich

Bild 4 von 12, Spielschritt 228 im selben Ablauf. [Spielszene als GIF ansehen](bilder/spiel.gif).

| Vorher | Nachher |
| --- | --- |
| ![LineRacer vor der Änderung](bilder/steuerung-vorher.jpg) | ![LineRacer nach der Änderung](bilder/steuerung-nachher.jpg) |

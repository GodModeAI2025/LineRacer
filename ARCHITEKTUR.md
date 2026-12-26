# LineRacer 2.3 · Architektur

## Bestehendes Spiel und Darstellung

GitHub Pages liefert die statischen Dateien aus `docs/`. Die Anwendung lädt ihre Module, Schriften und Spielgrafiken vom gleichen Ursprung. `server.mjs` dient der Vorschau auf dem eigenen Rechner. Das Spiel benötigt WebGL 2 und für den Mehrspieler-Modus einen sicheren Browserkontext. Die bisherige Aufteilung in Module bleibt erhalten. Der Spielstand der Solo-Meisterschaft verbleibt im Browser.

Die Simulation in [race.js](docs/race.js) berechnet 120 feste Schritte pro Sekunde. Die Darstellung in [world.js](docs/world.js) blickt bei Tempo weiter voraus und liefert dem Fahrer bei reduzierter Bewegung ein ruhigeres Bild. [app.js](docs/app.js) prüft in Schritten von fünf Metern die nächsten 1,65 Fahrsekunden auf eine deutliche Richtungsänderung. Dafür nutzt es die vorhandene Streckenfunktion. Der Vorlauf endet an der Ziellinie. Er hat keinen Einfluss auf Fahrphysik oder KI.

| Aufgabe | Entscheidung und Grenze |
| --- | --- |
| Szene | Das vorhandene [Three.js](docs/lib/three.LICENSE.txt) zeichnet Stadt, Beleuchtung, Rückspiegel und Fahrzeuge. Ein Wechsel zu [Godot](https://github.com/godotengine/godot) würde einen neuen Export und eine zweite Fassung der bestehenden Spiellogik erfordern. |
| Kontakte | Die Simulation prüft Spurlage, Abstände und Zeitfenster. [Jolt](https://github.com/jrouwe/JoltPhysics) bei frei beweglichen Starrkörpern neu bewerten. |
| Gelände | Die Straße entsteht aus einer geschlossenen Kurve. [Terrain3D](https://github.com/TokisanGames/Terrain3D) für gemaltes Gelände und [Godot Voxel](https://github.com/Zylann/godot_voxel) für abtragbares Gelände haben hier keine Aufgabe. |
| Gegner | Die KI wählt eine Spur auf der Rennstrecke. [Recast](https://github.com/recastnavigation/recastnavigation) bei frei befahrbaren Flächen mit mehreren Wegen neu prüfen. |
| Lichteffekte | Die vorhandenen Materialien und Renderziele genügen. [Effekseer](https://github.com/effekseer/Effekseer) lohnt eine neue Bewertung bei einer größeren Sammlung eigens gestalteter Effekte. |

## Ein Raum, sechs Startplätze

Der Gastgeber belegt Platz 0. Für die Plätze 1 bis 5 ist jeweils eine eigene Einladung nötig. [lobby.js](docs/lobby.js) verwaltet die Bestätigung, [network.js](docs/network.js) ordnet die Verbindung und Eingaben einem Platz zu. Der Gastgeber berechnet alle Bikes. Ein Gast übermittelt seine Tasten und bekommt den Spielstand aus seiner Perspektive. Für die gemeinsame Startfreigabe zählt jedes Gerät. Bricht die Verbindung beim Laden oder im Countdown ab, geht es zurück ins Startfeld. Nach dem Start übernimmt die KI einen verlorenen Gast. Der Raum endet mit dem Gastgeber. Die Meisterschaft im Raum hat einen eigenen, flüchtigen Stand.

### Online

Der Link enthält Platz und 16 zufällige Bytes im Adressfragment. Wer den noch offenen Link hat, kann den Platz belegen. Beim Öffnen entfernt das Spiel das Fragment aus der Adresszeile. Erst eine Bestätigung startet [wire.js](docs/wire.js). Es nutzt den Verbindungsaufbau aus [Schlammspur](https://github.com/GodModeAI2025/schlammspur/blob/main/src/wire.js), begrenzt auf einen Gast pro Einladung. [PeerJS Cloud](https://peerjs.com/server/cloud) vermittelt unter einer vom Spiel, Platz und Link abgeleiteten Kennung. Google STUN hilft bei der Suche nach einem direkten Weg. Beide Dienste sehen Verbindungsdaten. Die Gegenstelle kann die IP-Adresse sehen.

Für Netze mit eingeschränkten Direktverbindungen lässt sich ein eigener TURN-Dienst angeben. Zugangsdaten gelten nur für diesen Verbindungsaufbau. Nach Öffnung des geordneten WebRTC-Kanals schließt die Vermittlung. Die erste Namensmeldung bestätigt den Platz. Eine neue Verbindung erfordert eine neue Einladung. Spieldaten und Steuerung teilen sich online einen geordneten Kanal. Auf stark verzögerten Verbindungen können Bilder später eintreffen.

### WLAN

Das lokale Verfahren überträgt die Verbindungsdaten im Einladungs- und Antwortcode. Es verwendet ausschließlich lokale Adresskandidaten. Der Gast muss die Antwort zurückgeben. Die Kamera wird nur zum gewählten QR-Scan geöffnet. Der geordnete Steuerkanal trägt Start und Ergebnis. Ein zweiter Kanal darf alte Zwischenbilder auslassen.

### Gemeinsamer Schutz

Beide Verfahren verwenden das unveränderte lokale [Datenkanalmodul](docs/lib/pq.min.js) mit den dort enthaltenen Lizenzhinweisen. Der Browser prüft die Integrität beim Laden. Der zweite WLAN-Kanal teilt die Sitzung mit dem Steuerkanal. Schlägt der Aufbau fehl, gibt es keinen ungeschützten Ersatzkanal. Verbindungsprotokoll 4 setzt die aktuelle Fassung auf beiden Geräten voraus. Die Regeln ersetzen keine unabhängige Turnieraufsicht. Der Gastgeber hat die Hoheit über das Ergebnis.

[Prüfungen und Grenzen](RENNTEST.md) · [Bedienung](README.md)

## Grafik und Steuerung · 26. Dezember 2026

Die Pause-Taste und das Pausenmenü beachten den seitlichen Schutzrand. Für die Rennzeit und die Pause gilt derselbe rechte Schutzrand. Im Querformat bis 330 Pixel Höhe sind Karte und Tempoanzeige kleiner. Im flachen Querformat steht das Impressum oben zwischen Marke und Tasten. Die untere Leiste fängt dort keine Eingaben für Einstellungen oder Hauptmenü ab.

Die Seite lädt die lokalen ES-Module aus docs über HTTP. Die Startseite und die Verweise auf die geänderten Module tragen denselben Stand. Eine Berührung wechselt die Richtung, indem die Steuerung unter dem Kontakt neu ermittelt wird. Belegte Tasten anderer Kontakte bleiben erhalten.

Der Finger kann direkt von links nach rechts gleiten. Bremse und Schild bleiben dabei unabhängig gedrückt. Die Anzeige trennt ein bereites Item von einer bereits verbrauchten Aktion.

Die Umsetzung liegt in [`docs/app.js`](docs/app.js), [`docs/world.js`](docs/world.js), [`docs/lighting.js`](docs/lighting.js), [`tools/line-pair.cjs`](tools/line-pair.cjs).

Bei laufender Uhr in Chrome auf einem Mac mit M5 Max ergaben sich bei 1.280 × 720 Pixeln 60,1 Bilder pro Sekunde vor und 60,2 nach der Änderung. Bei 844 × 390 Pixeln mit emulierter Berührung und doppelter Pixeldichte waren es 60,2 und 60,2. Gezählt wurden über jeweils 3,1 Sekunden Browserbilder mit WebGL-Zeichnung. Das ist eine kurze Messung auf diesem Mac.

Die [Vergleichsbilder und die Prüfschritte](PROMPT.md#bildvergleich) gehören zur Dokumentation. Das Spiel lädt das GIF nie. Die Tests öffneten die lokale Einzelausgabe und die Website aus `docs` in Chromium, Firefox und WebKit. Die schmale Ansicht ist eine Simulation.

Die Hinweise aus [Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) und [GameDev Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) wurden für die Reihenfolge der Prüfung genutzt. Erst eine Spielaktion ausführen, dann Eingabe und Rückmeldung getrennt beurteilen. Die vorhandenen Browserprüfungen übernehmen die Wiederholung. Dafür braucht die Spielseite keinen zusätzlichen Dienst.

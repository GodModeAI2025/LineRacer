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

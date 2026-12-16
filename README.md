# LineRacer

**[Jetzt im Browser fahren](https://godmodeai2025.github.io/LineRacer/)** · [Impressum](https://godmodeai2025.github.io/MarkZimmermann/#haftung)

Sechs Light-Cycles, drei Runden und in jedem Level eine neue Strecke. Du startest direkt im Spiel. Fahre solo gegen fünf KI-Fahrer oder trete mit bis zu fünf Freunden im selben WLAN an. Für die Spieler sind weder Installation noch Benutzerkonto oder ein eigener Server nötig.

[![LineRacer im Rennen auf Sunset Bay mit aktiver Lichtmauer, Rückspiegel und Streckenkarte](Rennen.jpg)](https://godmodeai2025.github.io/LineRacer/)

## Erste Runde

Drücke **Enter**, halte **W** und fahre durch die erste Reihe leuchtender Blitzboxen. Mit **E** ziehst du eine Lichtmauer hinter dir hoch. Lenke dabei quer über die Fahrbahn, um deine Verfolger zu bremsen. Der Rückspiegel blendet sich dabei automatisch ein.

| Aktion | Tastatur |
| --- | --- |
| Gas, Bremse | W / S oder ↑ / ↓ |
| Lenken | A / D oder ← / → |
| Item einsetzen | E oder Umschalt |
| Schild | Leertaste |
| Rückspiegel | Q halten |
| Pause | Esc oder P |
| Ton, Vollbild | M, F |
| Menü | Pfeiltasten, Enter, Esc |

Auf Touch-Geräten beschleunigt dein Bike automatisch. Mit den Tasten am Bildschirm lenkst und bremst du oder aktivierst Schild und Item. Querformat gibt dir mehr Sicht in den Kurven. Musik, Motoren und Effekte starten nach der ersten Eingabe. Im Menü kannst du ihre Lautstärke regeln.

Die türkisfarbenen Pfeile geben dir einen Schub. Eine Blitzbox enthält ein Item, das du bis zum Einsatz aufbewahrst. Nach der ersten **Lichtmauer** kommen **Hyperboost**, **Phasensprung**, **Impulswelle** und **Zeitfalle** in wechselnder Reihenfolge. Der Schild schützt drei Sekunden und lädt anschließend neun Sekunden lang nach. Er kann gegnerische Lichtmauern durchbrechen.

## Meisterschaft

Für die Plätze 1 bis 6 gibt es **25, 18, 15, 12, 10 und 8 Punkte**. Bei gleicher Punktzahl zählen die Siege. Nach jedem Rennen geht es auf einer neuen Strecke weiter. Die Levelnummer bestimmt Kurven, Höhenprofil, Tunnel, Boost-Pads und Boxen für alle Fahrer. Es gibt kein festes Finale.

Der Solo-Spielstand mit Level, Punkten und Siegen bleibt im lokalen Speicher dieses Browsers. Im LAN zählt die Serie für die sechs Startplätze des aktuellen Raums. Der Solo-Spielstand bleibt dabei unverändert.

## Zusammen im WLAN

1. **Gastgeber** öffnet **LAN-Rennen → Raum erstellen → Einladen**. Teile die Einladung per Link, kopiertem Code oder QR-Code mit genau einem Gast. Lass den Tab offen.
2. **Gast** öffnet den Link und wählt **Beitreten**. Alternativ unter **LAN-Rennen → Beitreten** den Code einfügen oder scannen. **Antwort erzeugen** drücken und den Antwortcode zurückgeben.
3. **Gastgeber** fügt die Antwort im ursprünglichen Tab ein und klickt auf **Verbinden**. Alternativ den Antwort-QR-Code dort scannen. Für jeden weiteren Gast eine neue Einladung erzeugen.
4. Sobald alle Namen im Startfeld stehen, wählt der Gastgeber **Rennen starten**. Die KI übernimmt freie Plätze. Der Gastgeber steuert die gemeinsame Pause und den Wechsel zum nächsten Level.

Die Browser tauschen bei der Einladung die Daten für eine direkte WebRTC-Verbindung aus. Deshalb braucht es zwei Codes. Teile sie nur mit den Mitspielern. Die Kamera wird ausschließlich auf Wunsch zum Scannen geöffnet. Die Erkennung erfolgt lokal.

GitHub Pages liefert die Spieldateien. Der Browser des Gastgebers berechnet das Rennen und überträgt den Spielstand direkt an die Gäste. Es gibt keinen zusätzlichen Spiel-, Vermittlungs- oder Relayserver. Der Raum endet, wenn der Gastgeber ihn verlässt. Das lokale Netz muss direkte Verbindungen zwischen den Geräten erlauben. Gast-WLAN mit Geräteisolation, VPNs oder restriktive Browsereinstellungen können das verhindern. Beide Browser während des Rennens im Vordergrund lassen.

## Lokal entwickeln

Voraussetzungen sind Node.js ab Version 18 und ein moderner Browser mit WebGL 2. Die Browserbibliotheken, Schriftarten und Bilder liegen im Repository. Es ist kein Paketdownload nötig.

```sh
npm test
npm start
```

[Lokale Vorschau öffnen](http://127.0.0.1:4328/). Der optionale Node.js-Server lauscht nur auf diesem Rechner. Mit der Umgebungsvariable `PORT` lässt sich der Port ändern. GitHub Pages veröffentlicht den Ordner [docs](docs) aus `main` ohne weiteren Build.

Die Simulation läuft mit 120 Schritten pro Sekunde. Die [Tests](tests) prüfen unter anderem Streckenschluss, Kollisionen, die fünf Fähigkeiten, Zielzeiten, Punktevergabe und den Austausch von LAN-Spielständen.

## Lizenzen und Gestaltung

Der Projektcode steht unter der [MIT-Lizenz](LICENSE). Die [Bilddokumentation](Bilder.md) enthält die drei Hintergrundmotive und ihre Prompts. Musik und Soundeffekte entstehen im Browser mit Web Audio.

- [Three.js](docs/lib/three.LICENSE.txt) für die WebGL-Grafik
- [qrcode-generator](docs/lib/qrcode-generator.LICENSE.txt) und [jsQR](docs/lib/jsqr.LICENSE.txt) für QR-Codes
- [Barlow](docs/assets/barlow.LICENSE.txt), [Barlow Condensed](docs/assets/barlow-condensed.LICENSE.txt) und [Rajdhani](docs/assets/rajdhani.LICENSE.txt)

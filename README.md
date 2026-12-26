# LineRacer

**[Jetzt im Browser fahren](https://godmodeai2025.github.io/LineRacer/)** · [Impressum](https://godmodeai2025.github.io/MarkZimmermann/#haftung)

[**Spielszene als GIF** · 3,6 s](bilder/spiel.gif) · [Vorher und nachher](PROMPT.md#bildvergleich) · [Steuerung](PROMPT.md#bedienung) · [Architektur](ARCHITEKTUR.md)

Sechs Light-Cycles, drei Runden und in jedem Level eine neue Strecke. Du startest direkt im Spiel. Fahre solo gegen fünf KI-Fahrer oder trete gegen bis zu fünf Freunde an. Einladungen funktionieren online per Link und im gemeinsamen WLAN per Code. Für die Spieler sind weder Installation noch Benutzerkonto oder ein eigener Server nötig.

[![Schild im Neonrennen mit Streckenkarte und Rückspiegel](Rennen.jpg)](https://godmodeai2025.github.io/LineRacer/)

## Erste Runde

Drücke **Enter**, halte **W** und fahre durch die erste Reihe leuchtender Blitzboxen. Die fünf Symbole laufen 1,4 Sekunden durch. Sobald die Lichtmauer einrastet, ist sie einsatzbereit. Mit **E** ziehst du eine Lichtmauer hinter dir hoch. Lenke dabei quer über die Fahrbahn, um deine Verfolger zu bremsen. Der Rückspiegel ist von Anfang an sichtbar.

| Aktion | Tastatur |
| --- | --- |
| Gas, Bremse | W / S oder ↑ / ↓ |
| Lenken | A / D oder ← / → |
| Item einsetzen | E oder Umschalt |
| Schild | Leertaste |
| Rückspiegel | Q zum Ein- oder Ausschalten |
| Pause | Esc oder P |
| Ton, Vollbild | M, F |
| Menü | Pfeiltasten, Enter, Esc |

Bei höherem Tempo schaut die Kamera weiter durch die Kurve. Unter der Platzanzeige steht, in welche Richtung du als Nächstes lenken musst. Bei einer bevorstehenden Kurve siehst du die verbleibenden Meter. Für eine ruhigere Kamera aktiviere „Bewegung reduzieren“ auf deinem Gerät.

Auf Touch-Geräten beschleunigt dein Bike automatisch. Mit den Tasten am Bildschirm lenkst und bremst du oder aktivierst Schild und Item. Querformat gibt dir mehr Sicht in den Kurven. Musik, Motoren und Effekte starten nach der ersten Eingabe. Im Menü kannst du ihre Lautstärke regeln.

Die türkisfarbenen Pfeile geben dir einen Schub. Die eingesammelte Blitzbox zerfällt und bleibt für alle Fahrer dieser Runde verschwunden. Die übrigen Boxen in der Reihe kannst du weiter ansteuern. Pro Reihe und Fahrer gibt es höchstens ein Item. Du kannst es bis zum Einsatz aufbewahren. Nach der ersten **Lichtmauer** kommen **Hyperboost**, **Phasensprung**, **Impulswelle** und **Zeitfalle** in wechselnder Reihenfolge. Der Schild schützt drei Sekunden und lädt anschließend neun Sekunden lang nach. Er kann gegnerische Lichtmauern durchbrechen.

## Meisterschaft

Für die Plätze 1 bis 6 gibt es **25, 18, 15, 12, 10 und 8 Punkte**. Bei gleicher Punktzahl zählen die Siege. Nach jedem Rennen geht es auf einer neuen Strecke weiter. Die Levelnummer bestimmt Kurven, Höhenprofil, Tunnel, Boost-Pads und Boxen für alle Fahrer. Es gibt kein festes Finale.

Der Solo-Spielstand mit Level, Punkten und Siegen bleibt im lokalen Speicher dieses Browsers. Im Mehrspieler-Modus zählt die Serie für die sechs Startplätze des aktuellen Raums. Der Solo-Spielstand bleibt dabei unverändert.

## Online per Einladungslink

1. Wähle **Mehrspieler → Raum erstellen → Online einladen → Link erstellen**. Schicke den Link privat an eine Person. Lass die Seite im Vordergrund.
2. Die eingeladene Person öffnet den Link auf ihrem Gerät und wählt **Beitreten**. Der Startplatz ist damit belegt. Ein Antwortcode entfällt.
3. Wiederhole die Einladung für weitere Gäste. Für jeden Platz entsteht ein eigener Link. Mit **Rennen starten** füllst du die freien Plätze mit KI-Fahrern.
4. Der Gastgeber steuert die gemeinsame Pause und startet das nächste Rennen. Verliert ein Gast nach dem Start die Verbindung, fährt die KI für ihn weiter. Schließt der Gastgeber den Raum, endet das gemeinsame Spiel.

Die Person mit dem Link kann den Platz belegen, solange er offen ist. Erst nach Bestätigung vermitteln PeerJS Cloud und Google STUN die Verbindung. Dabei erhalten sie Verbindungsdaten. Die andere Seite kann deine IP-Adresse sehen. Das Rennen berechnet der Gastgeber. Ein eigener Spieler-Account entfällt.

In manchen Netzen kommt keine Direktverbindung zustande. Ihr könnt dann unter **Eigener TURN-Server** auf jedem Gerät einen Dienst eurer Wahl eintragen. Das Spiel liefert keinen TURN-Dienst mit und speichert dessen Zugangsdaten nicht. Für einen abgebrochenen Platz eine neue Einladung erzeugen.

## Zusammen im WLAN

1. **Gastgeber** öffnet **Mehrspieler → Raum erstellen → WLAN-Code**. Teile die Einladung per Link, kopiertem Code oder QR-Code mit genau einem Gast. Lass den Tab offen.
2. **Gast** öffnet den Link und wählt **WLAN-Code**. Alternativ unter **Mehrspieler → WLAN-Code** den Code einfügen oder scannen. **Antwort erzeugen** drücken und den Antwortcode zurückgeben.
3. **Gastgeber** fügt die Antwort mit **⌘V** oder **Strg+V** im ursprünglichen Einladungsfenster ein. Die Verbindung startet automatisch. Alternativ den Antwort-QR-Code scannen oder ein Bildschirmfoto über **QR-Bild** einlesen. Für jeden weiteren Gast eine neue Einladung erzeugen.
4. Sobald alle Namen im Startfeld stehen, wählt der Gastgeber **Rennen starten**. Die KI übernimmt freie Plätze. Der gemeinsame Countdown beginnt, wenn jedes Gerät die Strecke aufgebaut und das erste Bild gezeichnet hat. Der Gastgeber steuert die gemeinsame Pause und den Wechsel zum nächsten Level.

Beim ersten Start kann die Grafik auf dem iPhone länger laden. Auf dem Bildschirm des Gastgebers steht, auf wen das Spiel noch wartet. Lasst die Spielseite auf allen Geräten im Vordergrund. Mit **Zurück zum Startfeld** könnt ihr den Start abbrechen. Nach 60 Sekunden ohne gemeinsame Startbereitschaft kehrt ihr ins Startfeld zurück. Solange die Verbindung steht, könnt ihr dort ohne neue Einladung erneut starten. Bei einem Verbindungsverlust während des Ladens lädt der Gastgeber den betroffenen Gast neu ein.

Wenn die Kamera den Code nicht erkennt, tippe ihn auf dem anderen Gerät zum Vergrößern an. Halte den ganzen Code samt weißem Rand im Bild. Verwende auf beiden Geräten dieselbe Version und nach einem Neuladen eine frische Einladung.

Die Browser tauschen bei der Einladung die Daten für eine direkte WebRTC-Verbindung aus. Deshalb braucht es zwei Codes. Teile sie nur mit den Mitspielern. Die Kamera wird ausschließlich auf Wunsch zum Scannen geöffnet. Die Erkennung erfolgt lokal.

Für WLAN-Codes genügt nach dem Laden der Seite die direkte Verbindung im lokalen Netz. Die Vermittlung des Online-Modus bleibt für diesen Platz ausgeschaltet. WLAN-Gäste und online eingeladene Gäste können im selben Rennen fahren. Der Raum endet, wenn der Gastgeber ihn verlässt. Das lokale Netz muss direkte Verbindungen zwischen den Geräten erlauben. Gast-WLAN mit Geräteisolation, VPNs oder restriktive Browsereinstellungen können das verhindern. Beide Browser während des Rennens im Vordergrund lassen.

**Umstieg auf 2.3** · Lade das Spiel auf allen Geräten neu und erzeuge frische Einladungen. Das neue Verbindungsprotokoll übernimmt keine Codes aus 2.2. Dein gespeicherter Solostand bleibt erhalten.

## Lokal entwickeln

Voraussetzungen sind Node.js ab Version 18 und ein moderner Browser mit WebGL 2. Die Browserbibliotheken, Schriftarten und Bilder liegen im Repository. Für den Start und die Modultests ist kein Paketdownload nötig.

```sh
npm test
npm start
```

[Lokale Vorschau öffnen](http://127.0.0.1:4328/). Der optionale Node.js-Server lauscht nur auf diesem Rechner. Mit der Umgebungsvariable `PORT` lässt sich der Port ändern. GitHub Pages veröffentlicht den Ordner [docs](docs) aus `main` ohne weiteren Build.

Die Simulation läuft mit 120 Schritten pro Sekunde. Die [Tests](tests) prüfen unter anderem Streckenschluss, Kollisionen, die fünf Fähigkeiten, Zielzeiten, Punktevergabe und den Austausch von Spielständen.

Für die ergänzenden Browserprüfungen in einem zweiten Terminal bei laufendem Vorschau-Server und installiertem Chrome

```sh
npm ci --ignore-scripts
npm run test:bild -- ./aufnahmen
npm run test:wlan
FULL=1 npm run test:online
```

Der letzte Test nutzt die öffentliche Vermittlung mit zwei Testprofilen. Er vergleicht nach drei Runden die Zielwertung und startet das nächste Level. Für Firefox als Gast zuerst den Browser für die festgeschriebene Playwright-Version einrichten und `FULL=1 npm run test:online -- firefox` nutzen.

[Auftrag und Erkenntnisse](PROMPT.md) · [Architektur](ARCHITEKTUR.md) · [Fahrvergleich mit Bildpaar](RENNTEST.md)

## Lizenzen und Gestaltung

Der Projektcode steht unter der [MIT-Lizenz](LICENSE). Die [Bilddokumentation](Bilder.md) enthält die drei Hintergrundmotive und ihre Prompts. Musik und Soundeffekte entstehen im Browser mit Web Audio.

- [Three.js](docs/lib/three.LICENSE.txt) für die WebGL-Grafik
- [Datenkanal mit Noble-Bibliotheken](docs/lib/pq.min.js) mit Lizenzhinweisen im Dateikopf
- [fflate](docs/lib/fflate.LICENSE.txt) für kompakte Verbindungscodes
- [qrcode-generator](docs/lib/qrcode-generator.LICENSE.txt) und [jsQR](docs/lib/jsqr.LICENSE.txt) für QR-Codes
- [Barlow](docs/assets/barlow.LICENSE.txt), [Barlow Condensed](docs/assets/barlow-condensed.LICENSE.txt) und [Rajdhani](docs/assets/rajdhani.LICENSE.txt)

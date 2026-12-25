# Sichtprüfung und Fahrvergleich

Für jede Serie wurde derselbe Ablauf mit zwölf Bildern wiederholt. Die erste Fahrt zeigt den Stand vor der Überarbeitung. Die letzte zeigt, was sich bei gleichen Eingaben geändert hat.

## 1 · Ausgangslage

1. Der Leuchtstreifen des eigenen Bikes überstrahlt den Kontakt zum Belag.
2. Direkt am Rand sind die entfernten Hochhäuser genauso kontrastreich wie die Leitplanke.
3. Die starke Spiegelung lässt schwere Motorräder über der Fahrbahn schweben.
4. Große gelbe Pfeile an der Außenbande überstrahlen das Streckenbild.
5. Die enge Sicht auf die Außenbande verdeckt in schnellen Kurven den weiteren Verlauf.

## 2 · Sichtung und nächste Änderungen

1. Die ausgewogenere Spiegelung macht die Fahrspur klarer. Direkt außen liegt die Bande immer noch dicht an der Kamera.
2. Bei hohem Tempo zeigen die Schilder erst spät, welche Kurve folgt.
3. In der schmalen Ansicht liegen die Rundenanzeigen und der Spiegel dicht beisammen.

## 3 · Sichtung und nächste Änderungen

1. Auf schmalen Bildschirmen überlagern die Lenktasten die Schildanzeige.
2. In niedrigem Querformat sind die Menüzeilen teilweise nur 24 Pixel hoch.
3. Die Karte beginnt an mehreren Größen direkt über der Zeitanzeige.

## 4 · Sichtung und nächste Änderungen

1. Beim seitlichen Blick auf die Bande zählt auch der nächste Pfeil. Links und rechts müssen in der Testfahrt nachweisbar sein.
2. Bei zwei Fingern auf derselben Taste verschwindet die Markierung schon beim Loslassen des ersten Fingers.
3. Beim Wechsel vom WLAN-Code zum Link muss sich der Platz ohne zweiten Antwortcode zuordnen lassen.

## 5 · Schlussfahrt

Das eigene Bike steht optisch fester auf der Straße. Durch Dunst und abgeschwächte Reflexionen bleibt die Spur bis zur Kurvenausfahrt sichtbar. Der Rückspiegel zeigt weiter das Feld hinter dem eigenen Fahrzeug. Die Hinweise im vierten und sechsten Bild lauten „Links“ und „Rechts · 65 m“.

| Vorher | Nachher |
| --- | --- |
| ![Erste Linkskurve vor dem Umbau](bilder/fahrt-alt.jpg) | ![Mehr Sicht auf die Ausfahrt und Hinweis auf die Linkskurve](bilder/fahrt-neu.jpg) |

Sunset Bay, erste Runde nach 4,592 Sekunden, Platz zwei bei 264 km/h mit der ersten Lichtmauer. Die Kontrollfahrt benutzt 1.152 × 648 CSS-Pixel. Die erste Serie stammt aus [1a36188](https://github.com/GodModeAI2025/LineRacer/commit/1a36188a631f207fcbe511ac38047770bec09646). Die Kamera darf sich ändern. Zeit, Runde, Platz, Tempo und Gegenstand stimmen an allen zwölf Messpunkten mit der ersten Serie überein. Das Ziel nach drei Runden wird mit 1:45,658 erreicht.

### Wiederholung

1. Lokalen Server wie in der [Anleitung](README.md) starten. `npm run test:bild -- ./aufnahmen` schreibt die zwölf Bilder und `fahrt.json`. Der Test verwendet nur im Soloprofil denselben Startwert und eine kontrollierte Uhr mit 30 Bildern pro Sekunde.
2. [Fahrfolge](tools/line.cjs) von Startbild, Startfeld, Boxen, Lichtmauer, Ausfahrt, Schild und Kurve über Tunnel, zweite Runde, Hafen und dritte Runde bis zum Ergebnis verfolgen.
3. Für die Geschwindigkeitsmessung ein neues Profil mit normaler Browseruhr nehmen. Nach dem Countdown Gas halten, die erste Sekunde auslassen und die Abstände der folgenden Bildaufrufe messen.
4. `npm run test:wlan` testet Einladung und Antwortcode in Chrome. `FULL=1 npm run test:online -- firefox` testet den Link zwischen Chrome und Firefox einschließlich Wertung und Folgerennen. Die Auswahl `webkit` verwendet ein schmales Fenster und Berührungseingaben.

### Gemessener Umfang

- Chrome 159 auf einem M5 Max mit Metal. In je zwölf Sekunden bei 390 × 844, 1.440 × 810 und 1.920 × 1.080 jeweils 720 Bildabstände, 60 Bilder pro Sekunde, 95. Perzentil 16,8 ms. Bei 1.440 × 810 hatte auch der Ausgangsstand 60 Bilder pro Sekunde. Das ist eine Messung des Browser-Takts auf diesem Rechner.
- Start und Fahrt auf 15 Fenstergrößen ab 320 × 568. Auf sechs Formaten drei gleichzeitige Finger, zwei Finger auf einer Taste, einzelnes Lösen, Abbruch, Pause und Fortsetzung in Chrome. Automatische Prüfung mit axe-core auf Startseite, Raumwahl, Startfeld, Online-Einladung, Fahrt und Pause ohne gemeldete Verstöße in den getesteten Regeln.
- 35 Modultests. Eine Fahrt mit sechs getrennten Profilen, davon vier Gäste über Link und einer per WLAN-Code. Der Gastgeber und die Gäste sahen dasselbe Startfeld. Bei getrennten Zweierfahrten mit Firefox, Chrome und WebKit stimmten am Ziel jeweils alle sechs Zeilen der Wertung überein.
- Die iPhone-Simulation mit Safari 27.2 erreichte über den Link das Startfeld, fuhr, pausierte zusammen mit dem Gastgeber und setzte die Fahrt fort. Ein weiterer Test erzwang einen lokalen TURN-Dienst und prüfte den gewählten Transport vor und nach der Pause.

Die Netzwerkprüfungen liefen auf einem Mac. Für ein reales Telefon, sechs unterschiedliche Geräte, schwankenden Mobilfunk und voneinander getrennte Anschlussnetze sind keine Aussagen zur Bildrate oder Verbindungsquote möglich.

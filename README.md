# Die Monsterinsel

[![Ein rotes Flugzeug fliegt über die Monsterinsel, dahinter ein See und Schneeberge](pictures/island.jpg)](https://untergasser.github.io/monster_island/)

## ▶ [Jetzt spielen](https://untergasser.github.io/monster_island/)

Ein 3D-Spiel für Kinder, in dem gemalte Monster lebendig werden. Es läuft direkt im Browser, am
Computer mit Tastatur oder Controller und auf dem Tablet mit den Fingern. Man muss nichts
installieren und sich nirgends anmelden. Das Spiel setzt keine Cookies und lädt nichts von fremden
Servern.

## Von der Zeichnung ins Spiel

Die Monster, die Tiere und auch die Spielfigur sind nach Kinderzeichnungen gebaut. Alle Zeichnungen
liegen im Ordner [scan](scan).

| Gemalt | Im Spiel | Gemalt | Im Spiel |
| :---: | :---: | :---: | :---: |
| ![Gemaltes Flammenwesen](pictures/drawing_flame.jpg) | ![Flammenwesen im Spiel](pictures/game_flame.jpg) | ![Gemaltes Flugzeug](pictures/drawing_plane.jpg) | ![Flugzeug im Spiel](pictures/game_plane.jpg) |
| **Flammenwesen** | wohnt im Vulkan und wirft Feuerbälle | **Flugzeug** | startet neben der Startwiese |
| ![Gemalte Sepia mit Boot](pictures/drawing_sepia.jpg) | ![Sepia im Spiel](pictures/game_sepia.jpg) | ![Gemalter T-Rex mit Reiter](pictures/drawing_trex.jpg) | ![T-Rex im Spiel](pictures/game_trex.jpg) |
| **Sepia** | hält Boote fest, die ihr zu nahe kommen | **T-Rex** | wird zahm, wenn er Fleisch bekommt |

## Was du erleben kannst

- **Die Insel entdecken:** Wald, Dschungel, Höhlen, zwei Seen, Schneeberge mit einer Hochebene,
  eine Wüste mit einer Pyramide, in der eine Mumie wohnt, und ein Vulkan, der immer wieder
  ausbricht. Es wird Nacht, es regnet und gewittert, in der Wüste toben Sandstürme und in den
  Bergen Schneestürme.
- **Reiten, rudern, tauchen, fliegen:** Pferde lassen dich sofort aufsteigen, ein T-Rex erst, wenn
  du ihm Fleisch zugeworfen hast. Boote liegen an den Ufern, das Flugzeug steht neben dem Start.
- **Dich wehren:** Mit einem Schwert, die Karte zeigt, wo welche sind. Und mit Meerschweinchen:
  Fütterst du sie mit Löwenzahn, helfen sie dir, wenn du ein Monster angreifst.
- **Meerschweinchen retten:** Flugsaurier tragen sie in ihre Nester auf den Gipfeln und auf den
  Felstürmen im Dschungel. Triffst du einen vom Flugzeug aus, lässt er sein Meerschweinchen los.
  Deine eigenen fliegen mit dir mit.

| ![Der Bossdrache fliegt um den Vulkan](pictures/dragon.jpg) | ![Ein Dunkeldino in der Kristallhöhle](pictures/crystal.jpg) |
| :---: | :---: |
| Der Bossdrache kommt heraus, wenn der Vulkan ausbricht | In den Höhlen wohnt der Dunkeldino |
| ![Ein Blitzmensch im Gewitter](pictures/storm.jpg) | ![Auf der Hochebene steht ein Neandertaler, dahinter Schneeberge](pictures/plateau.jpg) |
| Blitzmenschen tauchen nur bei Regen und Gewitter auf | Auf der Hochebene wohnen die Neandertaler |

## Steuerung

| | Tastatur und Maus | Controller mit Steuerkreuz | Xbox, PlayStation | Tablet |
| --- | --- | --- | --- | --- |
| Laufen | `W` `A` `S` `D` | Steuerkreuz | linker Stick | links wischen |
| Rennen | Umschalttaste | Y festhalten | linker Knopf | links weit wischen |
| Springen, auf- und einsteigen | Leertaste | B | unterer Knopf | roter Pfeil |
| Umsehen | Pfeiltasten oder Maus ziehen | R festhalten und Steuerkreuz, L: wieder nach vorn | rechter Stick | rechts wischen |
| Tauchen (beim Schwimmen) | Umschalttaste | Y | linker Knopf | blauer Pfeil |
| Zuschlagen, im Flugzeug feuern | `E` oder Klick | A | rechter Knopf | grauer Knopf |
| Fleisch werfen | `F` | X | oberer Knopf | brauner Knopf |
| Große Karte | `M` | Select | Select | auf die Karte tippen |
| Pause | `P` | Start | Start | Knopf oben links |
| Hilfe | `H` | am Start und in der Pause: X | am Start und in der Pause: oberer Knopf | am Start und in der Pause: „Hilfe“ |
| Ton aus und an | `T` | in der Pause: A | in der Pause: rechter Knopf | in der Pause: „Ton ausschalten“ |

**Am Start** wählst du leicht, mittel oder schwer: mit Maus oder Finger, am Controller mit links
und rechts. Bei „Leicht“ passiert dir nichts, bei „Schwer“ kostet jeder Treffer ein Herz, und die
Karte zeigt keine Monster.

Alles zur Bedienung steht auch im Spiel: `H` drücken oder auf „Hilfe“ tippen.

**Im Flugzeug mit Tastatur oder Tablet:** Nach vorn gibst du Gas, zur Seite fliegst du Kurven. Ist
es schnell genug, steigt es, solange du die Taste zum Springen festhältst. Es sinkt mit der
Umschalttaste oder dem blauen Pfeil.

**Im Flugzeug mit Controller:** Wie mit einem echten Steuerknüppel: Nach vorn drücken sinkt, nach
hinten steigt, zur Seite fliegt Kurven. B (unterer Knopf) macht schneller, Y (linker) langsamer.
Mit X (oberer) steigst du aus, wenn es steht.

**Beim Tauchen** steuerst du wie im Flugzeug, sie schwimmt von selbst weiter.

**Controller:** Der Browser erkennt ihn erst, wenn du einen Knopf darauf drückst.

## Ohne Internet spielen

Oben auf dieser Seite auf **Code** und dann auf **Download ZIP** klicken, die Datei entpacken und
`index.html` doppelt anklicken.

## Für alle, die am Spiel basteln

Das Spiel besteht aus einfachen JavaScript-Dateien, die der Browser direkt lädt. Die einzige
Bibliothek ist [Three.js](https://threejs.org), sie liegt dabei. Die Kommentare im Code sind auf
Englisch.

```bash
node tools/test.js      # spielt das Spiel automatisch durch und prüft, ob alles klappt
node tools/measure.js   # misst, ob es flüssig läuft
node tools/caves.js     # prüft die Höhlen, wenn sich die Form der Insel geändert hat
```

Die Werkzeuge brauchen [Node.js](https://nodejs.org) ab Version 18, die ersten beiden auch Chrome.
Welche Regeln für den Code gelten und was im Spiel schon entschieden ist, steht in
[CLAUDE.md](CLAUDE.md).

## Lizenz

Das Spiel steht unter der [GPL-3.0](LICENSE), Three.js unter der
[MIT-Lizenz](three.LICENSE.txt).

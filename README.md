# pdl-lt-vsv (Version: Leipzig 0.1)
**VSV – Visualisierung Semantischer Vektoren.** Visualisierungstool für **diachrone Vektor-Datensätze** – im Geist des TensorFlow
Projectors, aber mit der **Zeit als wichtigster Achse**. Primärer Anwendungsfall
ist das DNB-Zeitenwende-Projekt (Wandel deutschen Militär-/Verteidigungsvokabulars
2010–2025); das Tool ist aber **domänenunabhängig** und rendert jeden Datensatz im
vereinbarten Bundle-Schema (siehe [`docs/SCHEMA.md`](docs/SCHEMA.md)).

Wie die Daten aussehen müssen: [`docs/SCHEMA.md`](docs/SCHEMA.md),
einschließlich des Suchraums für Nachbarabfragen (`meta.neighbor_space`). Die
Datengenerierung liegt im separaten Repo `pdl-lt-vsv-pipeline`; dort beschreibt
`internal/Readme Datenmodell.md`, was jede Visualisierung aus den Daten rechnet.

## Aktueller Stand

Eine **Workbench mit mehreren Werkzeugen** über demselben Bundle. Navigation
über die Icon-Rail links; das ⓘ unten öffnet die Info-Seite (Quellen, Methoden,
Software, Impressum; Esc schließt sie). Die App startet auf der Einführung. Das
Bundle wird einmal geladen und von allen Modulen geteilt — ein Modulwechsel verliert weder Auswahl noch Zeitposition.

| Modul | Was es zeigt |
|---|---|
| **Einführung** | Startseite: was das Werkzeug zeigt, wie man loslegt, Sprung zu jeder Visualisierung |
| **Datenquelle** | Bundle laden und prüfen: Projektion, Zeitraum, Facetten, Belegung je Zielwort |
| **Nächste Nachbarn** | Welche Wörter als Nachbarn infrage kommen (Wortart, Mindestbelegung, Stoppwörter …); gilt in allen Modulen |
| **Anker** | Welche Wörter als beschriftete Landmarken stehen, mit Label und Cluster; ergänzen, entfernen, importieren, exportieren (nur für die Sitzung) |
| **Wortraum (3D)** | Trajektorien durch den gemeinsamen Vektorraum, Zeit als Achse |
| **Ähnlichkeitsmatrizen** | T×T-Selbstähnlichkeit je Zielwort (Kiyama) |
| **Drift-Kurven** | Abstand zu einem Bezugszeitpunkt über die Zeit (Hamilton) |
| **Wort gegen Wort** | Kreuzähnlichkeit zweier Zielwörter je Zeitscheibe |
| **Nachbarschafts-Fluss** | Die k nächsten Nachbarn je Zeitscheibe als Bump-Diagramm |
| **Wandel-Ranking** | Welches Wort hat zwischen zwei Zeiträumen seine Nachbarn am stärksten gewechselt (Gonen) |

### Datenquelle

- **Domänenunabhängiger Bundle-Loader** mit Laufzeit-Validierung (zod). Zwei
  gleichwertige Quellen hinter einer Schnittstelle: **fertiges Bundle wählen**
  (Backend-Picker) oder **eigenes Bundle hochladen** (Dateiauswahl oder
  Drag-and-Drop einer Schema-JSON). Das eigene Bundle wird nur im Browser
  geöffnet; mitgewählte `.space_vectors.npy`/`.space_index.parquet` werden
  ignoriert.
- **Bundle-Übersicht**: Kennzahlen, Projektionsverfahren, Facetten-Schema und
  ein Belegungsbalken je Zielwort (Zeitscheiben mit `freq > 0`). Macht dünne
  Korpusstellen sichtbar, bevor man sie visualisiert.

### Wortraum (3D)

- **3D-Punktwolke** (react-three-fiber): Anker als beschriftete Landmarken,
  Zielwörter als bewegte Punkte, Kamera-Navigation.
- **Anker, die Zielwörter sind**, werden ausgeblendet (Schalter unter
  „Anker-Cluster“, voreingestellt an), aber nur für die gerade eingeblendeten
  Trajektorien, nicht für alle Zielwörter des Bundles. Bei langen
  Zielwortlisten wäre sonst kaum ein Anker übrig. Zugeordnet wird über das
  Lemma. Als Nachbar hervorgehobene Anker bleiben sichtbar.
- **Zeitachse**: kontinuierlicher Slider mit Interpolation und Abspiel-Button.
- **Trajektorien** je Zielwort mit Lücken-Behandlung (leere `freq==0`-Zellen
  unterbrechen den Pfad statt Bewegung zu erfinden).
- **Nearest-Neighbour-Overlay** + Panel (score/group) beim Scrubben, Länge per
  Regler einstellbar (Standard 10, höchstens 100 und höchstens die Listenlänge:
  1000 bei Abfragen über das Backend, sonst die Länge der vorberechneten Listen
  im Bundle; die ganze Liste steht unter „alle anzeigen“). Ausgewählt
  wird im vollen Vektorraum, der Regler schneidet nur die Anzeigeliste ab.
  Positionen kommen aus `anchors`, aus der Kandidatentabelle des Suchraums bzw.
  aus `neighbor_coords`. Im Panel blendet „×“ einen Nachbarn aus (als Stoppwort).
  Eine Zeile über der Liste sagt, welche Filter gelten.
- **Auflösungs-Gating**: liefert ein Bundle die optionalen Gütemaße `kontrast`/
  `generik` je Zelle (bislang das SGNS-Bundle), dämpft die Szene Punkte, Labels
  und Linien unterhalb gemessener Schwellen, statt sie zu verstecken – ohne
  diese Felder sieht die Ansicht unverändert aus.
- **Hinweiskarten** unter dem Nachbarn-Panel: Beleg-Anzeige (`freq` vs. Median
  des Worts) und ein Kasten zur zweistufigen Dimensionsreduktion SVD → PCA.
- **Konfidenz-Kodierung**: Punktgröße/Deckkraft ∝ `freq`.
- **Farbpalette** aus dem dataviz-Standard, hell/dunkel-fähig, CVD-validiert
  (Identität der Zielwörter zusätzlich per Direkt-Label gesichert).
- **Facetten-Filter + drei Ansichtsmodi** (Faceted Search, Multi-Select je
  Facette, aktive Filter als Chips, UND-Verknüpfung):
  - **Aggregiert** – eine Trajektorie je Wort (aus `aggregates`).
  - **Facettiert** – eine Linie je Facettenwert (aus `records`), Farbe trägt die
    Facette → Quellenunterschiede werden sichtbar.
  - **Streuung** – facettenaufgelöste Punktwolke je Wort (Unsicherheit/Konsens).

### Nächste Nachbarn

Eine Seite, auf der festgelegt wird, welche Wörter als Nachbarn infrage kommen.
Die Filter wirken in allen Modulen: Nachbarn-Panel, Punkte im Wortraum,
Nachbarschafts-Fluss.

- **Gerechnet wird im Backend**, im vollen Vektorraum und nach rohem Kosinus,
  nur unter den Kandidaten, die alle Filter passieren. Voraussetzung ist ein
  Bundle mit Suchraum (`meta.neighbor_space` plus `.space_vectors.npy` und
  `.space_index.parquet` neben dem JSON). Die Regeln stehen in `SCHEMA.md`.
- **Welche Filter es gibt, bestimmt das Bundle**; die Bedienelemente entstehen
  aus der Deklaration: Auswahl mit Anzahl je Wert (z. B. Wortart), Untergrenze
  (z. B. Mindestbelegung), Ausblenden-Schalter (z. B. Rednernamen). Je Filter
  lässt sich die Voreinstellung wiederherstellen.
- **Stoppwörter:** Das Bundle liefert eine Liste mit; gearbeitet wird mit einer
  Kopie (ergänzen, entfernen, als Textdatei herunter- und hochladen, auf die
  mitgelieferte Liste zurücksetzen). Abgleich über das Lemma. Die geänderte
  Liste bleibt je Bundle im Browser gespeichert.
- **Rückfall:** Ohne Suchraum, bei einem selbst hochgeladenen Bundle
  oder wenn das Backend nicht antwortet, gelten die vorberechneten `neighbors`
  des Bundles, mit Hinweis. Sie entsprechen genau den Voreinstellungen.

### Anker

Eine Seite für die Anker-Liste. Geladen werden die Anker des Bundles; geändert
wird nur für die laufende Sitzung, das Bundle bleibt unverändert. Neu laden
oder ein anderes Bundle öffnen stellt dessen Anker wieder her.

- **Suchfeld** über den ganzen Wortbestand mit Position im Bild: Anker des
  Bundles, Kandidaten des Suchraums (sobald geladen, nur solche ohne eigene
  Zeitscheibe) und `neighbor_coords`. Andere Wörter können nicht Anker werden,
  denn gerechnet wird nichts.
- **Liste der Anker** mit Label und Cluster, beides direkt änderbar; Cluster
  für neue Anker vorwählbar. Entfernen per ×, zurück auf die Anker des Bundles.
- **Export/Import** als Tabelle `lemma`, `label`, `cluster` (TSV; beim Import
  auch `;`/`,` oder eine reine Wortliste). Positionen kommen aus dem Bundle,
  Wörter ohne Position werden gemeldet und ausgelassen.
- **Wirkung:** Landmarken und Cluster-Legende im Wortraum; Nachbarn, die Anker
  sind, tragen dessen Label und Cluster (Zuordnung über das Lemma) — im Panel,
  im 3D-Bild und im Nachbarschafts-Fluss. Auswahl und Rang der Nachbarn ändern
  sich nicht.

### Ähnlichkeitsmatrizen (Kiyama)

Für jedes Zielwort eine **T×T-Matrix** `M[i][j] = cos(v_ti, v_tj)`: das Wort mit
sich selbst zu je zwei Zeitpunkten verglichen. Die Trajektorie zeigt, *wohin* ein
Wort gewandert ist; die Matrix zeigt, *wie* — Bruch, stetige Drift oder Rückkehr.

- **Small Multiples** über die ausgewählten Wörter, Klick öffnet die Detailansicht
  mit Achsen und Zellenauslesung; Hovern liest überall exakte Werte aus.
- **Gerechnet wird auf den vollen Vektoren**, nicht auf `coords_3d` — die
  3D-Projektion ist verlustbehaftet, Kosinuswerte daraus wären verzerrt. Liefert
  ein Bundle keine `vector`-Felder, wird der Rückfall angeschrieben.
- **Unbelegte Zeitscheiben (`freq == 0`) sind schraffiert, nicht eingefärbt.**
  „Kein Beleg" ist kein kleiner Wert — und die Sequential-Rampe lässt geringe
  Ähnlichkeit absichtlich gegen die Fläche zurücktreten.
- **Skala umschaltbar** gemeinsam ↔ je Matrix: gemeinsam macht Wörter
  vergleichbar, je Matrix macht die Binnenstruktur maximal sichtbar.
- **Metrik umschaltbar: Kosinus ↔ Nachbarschafts-Überlappung** (siehe unten).
  Klick auf eine Zelle der Detailansicht zeigt die Nachbarn beider Zeitscheiben
  als gemeinsame, weggefallene und hinzugekommene.

### Drift-Kurven (Hamilton)

`1 − cos(v_ref, v_t)` als Zeitreihe: **wie weit** hat sich ein Wort von seinem
Bezugspunkt entfernt? Das ist eine Zeile der Matrix, an der Achse gespiegelt —
und damit ablesbar statt nur sichtbar.

- **Bezugspunkt umschaltbar**, weil er bestimmt, welche Zeile man ansieht:
  *Erstbeleg* (je Wort der eigene erste Beleg — fair für Wörter, die erst später
  auftauchen), *Zeitpunkt* (dieselbe Scheibe für alle, streng vergleichbar) oder
  *Vorgänger* (Abstand zur Vorscheibe = Änderungsrate; Spitzen zeigen den
  Zeitpunkt der Bewegung).
- Wörter **ohne Beleg am gewählten Bezugspunkt** werden angeschrieben statt
  stillschweigend auf etwas anderes ausgewichen.
- Die Achse ist bei 0 verankert: Distanz 0 heißt „identisch mit dem Bezugspunkt"
  und ist ein echter Nullpunkt.
- Kennzahlentabelle: Drift zuletzt und stärkste Drift mit Zeitpunkt.
- **Metrik umschaltbar**: bei „Überlappung" ist die Kurve `1 − Überlappung`
  statt `1 − cos`.

### Nachbarschafts-Überlappung (Gonen)

Statt zwei Vektoren desselben Worts zu vergleichen, vergleicht diese Metrik seine
Top-k-Nachbarlisten: `overlap@k(tᵢ, tⱼ) = |NN_k(tᵢ) ∩ NN_k(tⱼ)| / k`
(Gonen et al., „Simple, Interpretable and Stable Method for Detecting Words with
Usage Change across Corpora", ACL 2020). Wenige gemeinsame Nachbarn = veränderter
Gebrauch.

- **Ergänzung zum Kosinus, nicht Ersatz.** Es wird kein Vektor über Zeitscheiben
  hinweg verglichen; jede Liste entsteht innerhalb ihrer Scheibe. Was am Vektor
  verzerrt ist (z. B. eine SVD-Achse, die nur eine Scheibe beschreibt), schlägt
  hier anders durch – weichen beide Maße stark voneinander ab, lohnt der Blick
  auf die Nachbarn.
- **Erklärbar:** zu jeder Zahl gibt es die Liste der gemeinsamen, weggefallenen
  und hinzugekommenen Nachbarn.
- **Ein gemeinsamer Schalter** „Metrik" in Matrizen und Drift (ein Store): die
  Drift-Kurve ist eine Zeile der Matrix, beide zeigen dieselbe Zahl. Dazu der
  Regler **k** (Standard 100, höchstens die Länge der Listen); geteilt wird durch
  die kürzere Liste, damit Identität auch bei kurzen Listen 1 ergibt.
- **Grundlage sind die gefilterten Nachbarlisten** (Seite „Filter für nächste
  Nachbarn"). `freq == 0` bleibt „nicht belegt": die Zelle ist leer, nicht 0.

### Wandel-Ranking

Die Frage ist hier nicht *wie* (Matrix) oder *wann* (Drift), sondern *welches
Wort* sich zwischen zwei Zeiträumen am stärksten verändert hat – und woran man es
sieht.

- **Zwei Zeiträume A und B** wählbar (Standard: erste gegen zweite
  Hälfte der Zeitscheiben). Je Zeitraum werden die Nachbarlisten der
  belegten Scheiben per Rangpunkten (Borda) zu einer Liste zusammengelegt: jede
  Liste auf die ersten k gekürzt, Rang r bekommt k − r Punkte. So hängt das
  Ergebnis nur von den Top-k ab, nicht von der Länge der gelieferten Listen
  (150 im Bundle, 1000 aus der Abfrage).
- **Tabelle je Zielwort**, aufsteigend nach Überlappung A ↔ B (stärkster Wandel
  zuerst); Wörter ohne Beleg in einem Zeitraum stehen am Ende.
- **Zufalls-Überlappung als Grundrauschen** (Ergänzung zum Paper): die belegten
  Scheiben von A und B werden ohne Rücksicht auf ihren Zeitraum auf zwei
  gleich große Gruppen verteilt, gepoolt und verglichen (Mittel über alle bzw.
  64 feste Zufalls-Aufteilungen) — dieselbe Pooling-Tiefe wie A ↔ B. Der Strich
  im Balken markiert sie; „Abstand" = Zufall minus A ↔ B. Nur ein deutlich
  positiver Abstand spricht für Wandel. Daneben, nur beschreibend, die
  Binnen-Überlappung je Zeitraum (Hälften gegeneinander).
- **Klick auf eine Zeile** zeigt die verlorenen, gemeinsamen und gewonnenen
  Nachbarn. k wie bei der Überlappung in Matrizen und Drift.

### Wort gegen Wort

`cos(v_a^t, v_b^t)` je Zeitscheibe — die einzige Ansicht, die zwei
*verschiedene* Zielwörter in Beziehung setzt: nähern sie sich an oder driften
sie auseinander? Gezeigt wird **ein Bezugswort gegen alle anderen** (n−1 Kurven
statt k·(k−1)/2 Paare, die keine Palette mehr trennt). Das Bezugswort ist
dasselbe „aktive Wort" wie im Wortraum.

### Nachbarschafts-Fluss

Bump-Diagramm der k nächsten Nachbarn: x = Zeit, y = Rang, eine Linie je Nachbarwort.
Die Ansicht, die eine gemessene Verschiebung **in Wörter übersetzt**.

- **Zahl der Rangplätze = Regler „Nachbarn“** (derselbe wie im Wortraum,
  Standard 10, höchstens 100); die Filter der Seite „Nächste Nachbarn“ gelten auch hier.
- **Farbe steht für die Nachbar-Gruppe**, nicht für das einzelne Wort — bei
  vielen Nachbarn trennt keine Palette alle Serien, und der Befund ist ohnehin,
  welche *Art* Umfeld welche ablöst. Die Wortidentität trägt die
  Direktbeschriftung.
- **Lücke = raus aus den Top-k**; kehrt ein Nachbar zurück, beginnt ein neues
  Segment. Zeitscheiben ohne Beleg sind schraffiert — auch dann, wenn das Bundle
  dort Nachbarn mitliefert.
- **Umschlag-Streifen** (↻) unter dem Plot: Anteil der Top-k, der gegenüber der
  Vorscheibe neu ist. Auf den Demo-Daten liegt der stärkste Umschlag für
  *Bundeswehr* mit 63 % bei 2022Q1.
- Tabelle aller Nachbarn mit Gruppe, bestem Rang, Dauer und Zeitraum.

Noch nicht enthalten (Planung im internen Spezifikationsdokument, nicht im Repo): serverseitige
Re-Projektion, facettenaufgelöste Ähnlichkeit, CSV-Export, UMAP/Sentiment.

## Architektur

```
backend/app/           FastAPI: bundles.py (listet + liefert Bundles) ·
                       neighbors.py (Nachbarabfragen über den Suchraum)
backend/tests/         pytest: Regeln aus SCHEMA.md + Konformitätstest
frontend/src/
  modules/registry.tsx Modul-Registry — verbindet Rail, Konfigurator, Hauptbereich
  modules/*.tsx        je ein Werkzeug (daten, nachbarfilter, anker, wortraum,
                       matrizen, drift, paare, nachbarn, wandel)
  state/               store.ts (Bundle/Zeit/Auswahl, global) · workbench.ts (Navigation)
                       · neighborFilters.ts (Nachbar-Filter, Abfrage beim Backend)
                       · anchors.ts (Anker der Sitzung, Import/Export)
                       · je Modul ein kleiner Options-Store (metricOptions
                       gemeinsam für Matrizen und Drift)
  viz/                 3D-Szene + Farbtokens; Rechenschicht: similarity.ts
                       (Kosinus/Kiyama) → series.ts (Drift, Paare) ·
                       overlap.ts (Nachbarschafts-Überlappung, Wandel-Ranking) ·
                       neighborFlow.ts (Nachbarn) · neighborPoints.ts +
                       resolution.ts (NN-Bildauflösung, Auflösungs-Gating);
                       Renderer: *Canvas.tsx, LineChart.tsx, hatch.ts (die eine
                       „kein Beleg"-Textur)
  ui/                  Shell-Bausteine (Rail, Header, Sektionen, Zeitachse,
                       NeighborKControl, MetricControl, NeighborDiff,
                       VolumeNote, ProjectionNote …)
  test/fixtures/       Demo-Bundles für die Tests
docs/SCHEMA.md         Datenvertrag (Bundle-Schema)
Dockerfile             Image für das Deployment (Frontend + Backend)
specs/                  Rohmaterial + Demo-Bundles (unverändert)  (git-ignored)
```

**Ein neues Visualisierungswerkzeug** = eine Datei in `modules/` plus ein Eintrag
in `MODULES`. Die Shell (`App.tsx`) kennt kein einzelnes Werkzeug.

Der Renderer kennt keine Domäne – alles Konkrete (Entities, Zeitscheiben,
Facetten, Cluster) stammt aus dem geladenen Bundle.

## Starten (Entwicklung)

**Backend** (Port **8077** – per `--port` änderbar):

```bash
cd backend
uv sync                                                # legt .venv an und installiert exakt nach uv.lock
uv run uvicorn app.main:app --reload --port 8077
```

`uv sync`/`uv run` verwenden immer das `.venv` im `backend/`-Ordner – auch wenn
in der Shell ein anderes venv aktiv ist. Aktivieren ist nicht nötig.
Abhängigkeiten ändern: `uv add <paket>` (aktualisiert `pyproject.toml` und `uv.lock`).

- `GET /bundles` – Übersicht aller Bundles im `BUNDLES_DIR` (Default
  `backend/bundles/`, per Env überschreibbar).
- `GET /bundles/{id}` – Roh-JSON eines Bundles.
- `GET /bundles/{id}/neighbor-space` – Suchraum eines Bundles: Filter mit
  vorkommenden Werten, Stoppwörter, Kandidatentabelle (404 ohne Suchraum).
- `POST /bundles/{id}/neighbors` – Nachbarn aller Zielwörter und Zeitscheiben
  für `{k, filters, stopwords}`; `k` höchstens 1000 (Env `NEIGHBORS_K_MAX`).
  Antworten werden gzip-komprimiert.

Tests: `uv run pytest`. Neben den Regeltests an einem synthetischen Bundle
prüft ein Konformitätstest jedes Bundle in `BUNDLES_DIR` mit Suchraum: Eine
Abfrage mit den Voreinstellungen muss genau die mitgelieferten `neighbors`
ergeben (SCHEMA.md, „Konsistenz mit `neighbors`“).

**Frontend** (Vite-Dev-Server auf 5173, proxyt `/bundles` ans Backend):

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Zeigt das Backend auf einem anderen Port/Host, per Env setzen:
`VITE_API_TARGET=http://localhost:8077 npm run dev`.

Weitere Skripte: `npm run build`, `npm run typecheck`, `npm test` (vitest:
Schema gegen die Demo-Bundles, Rechenschicht inkl. Überlappung, Nachbar-Filter).

## Eigene Datensätze anzeigen

- **Ad-hoc:** JSON per „Eigenes Bundle hochladen…" wählen oder auf die Auswahl
  ziehen. Nachbar-Filter gelten dann nur mit den Voreinstellungen.
- **Dauerhaft:** JSON nach `backend/bundles/` legen (nicht im Git, siehe unten) → erscheint im Picker.
  Für Nachbar-Filter die Suchraum-Dateien aus `meta.neighbor_space`
  (`.space_vectors.npy`, `.space_index.parquet`) daneben legen; danach
  `uv run pytest`, der Konformitätstest prüft das neue Bundle mit.

Ungültige Bundles werden mit lesbarer Fehlermeldung abgewiesen (Schema- und
JSON-Syntaxfehler).

## Deployment (Docker)

Ein Image enthält Backend und gebautes Frontend: FastAPI liefert `/bundles` und
`/health` und das Frontend unter `/` (gleiche Origin, kein eigener Webserver).

```bash
docker build -t pdl-lt-vsv .
docker run -p 8000:8000 -v /pfad/zu/bundles:/data/bundles pdl-lt-vsv
```

- **Bundles liegen nicht im Image und nicht im Git**, sondern auf einem Volume
  unter `/data/bundles` (`BUNDLES_DIR`). Pro Bundle gehören das JSON sowie
  `.space_vectors.npy` und `.space_index.parquet` hinein. `backend/bundles/` ist
  git-ignoriert und dient nur der lokalen Entwicklung.
- `FRONTEND_DIST` (Pfad des gebauten Frontends), `NEIGHBORS_K_MAX` und
  `MAX_BODY_BYTES` (Obergrenze für Anfragekörper, Standard 2 MB) sind per Env
  überschreibbar. Health-Check: `GET /health`.
- **CORS** ist standardmäßig aus, weil Frontend und API unter derselben Origin
  laufen. Andere Origins bei Bedarf freigeben: `CORS_ORIGINS=https://a.example,https://b.example`.
- Der Container läuft als Benutzer `vsv` (UID 10001), nicht als root. Die
  Bundle-Dateien auf dem Volume müssen deshalb für andere lesbar sein (z. B.
  Dateien 644, Verzeichnisse 755).
- **Rate-Limiting** gehört in den Reverse-Proxy davor (z. B. Traefik-Middleware
  `ratelimit`), nicht in die App: nur der Proxy sieht die echte Client-Adresse.
  `POST /bundles/{id}/neighbors` rechnet je Anfrage einige hundert Millisekunden.

## Installation auf einem Offline-Rechner

Für Analyserechner ohne Internet (z. B. an der DNB), ohne Docker. Einmal als
root ausführen, solange der Rechner noch Netz hat:

```bash
curl -LsSf https://raw.githubusercontent.com/pdl-lex/pdl-lt-vsv/main/scripts/setup_offline.sh \
  | sudo bash -s -- <gruppe> [/opt]
```

Das Skript klont das Repo nach `<prefix>/pdl-lt-vsv`, installiert das Backend
(Python 3.14, `uv sync --locked`) und baut das Frontend. Node wird dafür nur
temporär heruntergeladen und danach wieder entfernt. Zum Schluss prüft es
offline, ob das Backend startet und das Frontend ausliefert. Danach gehört das
Repo der Gruppe `<gruppe>`, und `/etc/profile.d/pdl-lt-vsv.sh` schaltet uv
dauerhaft offline und setzt `FRONTEND_DIST`.

Starten: `cd <prefix>/pdl-lt-vsv/backend && uv run uvicorn app.main:app --port 8077`,
dann im Browser `http://localhost:8077`.

Es folgt denselben Konventionen wie `pdl-lt-vsv-pipeline/scripts/setup_offline.sh`.
Beide Repos unter demselben Prefix installieren: `pipeline_post.py` kopiert die
Bundles nach `../pdl-lt-vsv/backend/bundles/`.

## Lizenz

Quellcode und Dokumentation: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
© 2026 Wolfgang Huang, Bayerische Akademie der Wissenschaften.
Ausnahmen (Daten, Logo, Fremdkomponenten) stehen in [`LICENSE`](LICENSE).

# Sola - Balkonkraftwerk Ertragsplaner & Verschattungs-Rechner

Sola ist eine moderne, interaktive Webanwendung (Single-Page-App), mit der du den potenziellen Jahresertrag deines Balkonkraftwerks ermitteln kannst. Das Besondere: Sola nutzt **eigene Fotos deines Balkons**, um eine präzise Verschattungsanalyse (digitaler *Solar Pathfinder*) durchzuführen.

---

## 🌟 Features

- **Interaktiver Solar Pathfinder (Verschattungs-Maske)**:
  - Lade ein Foto deines Balkons hoch (Blickrichtung nach Süden bzw. in Ausrichtung des geplanten Panels).
  - Die App projiziert die exakte Sonnenlaufbahn für verschiedene Jahreszeiten (Sommersonnenwende, Tag-und-Nacht-Gleiche, Wintersonnenwende) direkt auf dein Foto.
  - Zeichne mit einem Pinsel Hindernisse (Bäume, Nachbarhäuser, Balkonüberdachungen) direkt auf das Foto.
  - Der Ertragsrechner ermittelt live, zu welchen Uhrzeiten die Sonne verdeckt wird und zieht diese Verluste ab.
- **GPS-Standortbestimmung**: Automatische Bestimmung deines Breitengrades für korrekte Sonnenbahnberechnung.
- **Handy-Sensoren auslesen**: Bestimme Ausrichtung (Azimut) und Neigungswinkel (Tilt) live vor Ort mit deinem Smartphone.
- **Wirtschaftlichkeit & Amortisation**: Live-Anzeige der jährlichen Ersparnis (€), Amortisationsdauer (Jahre) und CO₂-Einsparung (kg) basierend auf Strompreis und Eigenverbrauchsanteil.
- **Dynamische Diagramme**: Interaktive, SVG-basierte Grafiken für das stündliche Leistungsprofil (Sommer, Frühling, Herbst, Winter) sowie die monatliche Stromausbeute (kWh) mit Gegenüberstellung "Optimal vs. Verschattet".
- **Premium Design System**: Dunkles Theme, flüssige Animationen, intuitive Slider-Steuerung und Glassmorphismus-Oberfläche.

---

## 🚀 Deployment auf GitHub Pages

Die Anwendung ist als **rein clientseitige statische Web-App (HTML5, Vanilla CSS, Vanilla JS)** aufgebaut. Das bedeutet, dass sie sich ohne Build-Prozess direkt auf GitHub Pages hosten lässt.

### Schritt-für-Schritt-Anleitung:

1. **GitHub Repository erstellen**:
   - Logge dich auf GitHub ein und erstelle ein neues, öffentliches Repository (z.B. Name: `Sola`).
2. **Dateien hochladen**:
   - Initialisiere git im Ordner `Sola` auf deinem PC und pushe die Dateien auf GitHub:
     ```bash
     git init
     git add .
     git commit -m "Initial commit of Sola App"
     git branch -M main
     git remote add origin https://github.com/DEIN_BENUTZERNAME/Sola.git
     git push -u origin main
     ```
3. **GitHub Pages aktivieren**:
   - Navigiere in deinem GitHub Repository zu **Settings** -> **Pages**.
   - Wähle unter *Build and deployment* -> *Source* die Option **GitHub Actions** aus (wir haben bereits einen automatisierten Deployment-Workflow unter `.github/workflows/deploy.yml` hinterlegt!).
   - Sobald die Action durchgelaufen ist, findest du oben auf der Pages-Seite deine Live-URL!

---

## 📐 Mathematischer Hintergrund & Methodik

1. **Sonnenposition**:
   - Die App berechnet die Deklination der Sonne, den Stundenwinkel, die Rektaszension und die Greenwich-Sternzeit basierend auf dem aktuellen Datum, der Uhrzeit und deinen GPS-Koordinaten.
2. **Clear-Sky Strahlungsmodell**:
   - Ermittlung der direkten Solarstrahlung auf Meereshöhe unter Einbeziehung der atmosphärischen Luftmasse (Air Mass) sowie der diffusen Himmelsstrahlung.
3. **Transposition auf geneigte Flächen (Isotropic Sky Model)**:
   - Die Einstrahlung auf die geneigte Modulfläche ($I_T$) setzt sich zusammen aus direktem Strahlungsanteil, diffusem Himmelslicht (angepasst an Neigungswinkel und Sky-View-Faktor) und der Bodenreflexion (Albedo von 0,2).
4. **Verschattung**:
   - Der Ertragsrechner prüft für jede Stunde des Jahres, ob der Sonnenpunkt auf dem gezeichneten (roten) Pixel des hochgeladenen Fotos liegt. Ist dies der Fall, wird die Direktstrahlung für diese Stunde auf Null gesetzt. Der diffuse Himmelslichtanteil wird anteilig über den Himmelsöffnungsgrad (*Sky View Factor*) reduziert.

---

## 💻 Lokale Ausführung

Doppelklicke einfach auf die [index.html](file:///c:/Users/danhu/.gemini/antigravity/scratch/Sola/index.html) oder starte einen einfachen Webserver im Ordner `Sola`:

```bash
# Mit Python (standardmäßig installiert)
python -m http.server 8000

# Oder mit Node.js (falls installiert)
npx http-server .
```
Öffne anschließend `http://localhost:8000` im Browser.

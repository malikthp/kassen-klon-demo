# Kassen-Klon (Demo)

Eigenständiger, lokaler Kassen-Prototyp. Inspiriert von den **öffentlich beschriebenen Funktionen** der ready2order-Website (Basis-Funktionen, Gastro, Kartenzahlung, digitaler Bon, Kassenbuch, Kunden/Lieferanten, Multi-Login, Umsatzanalyse, Produkt- und Lagerpflege, Schichtabschluss).

**Kein** Logo, Branding, Code oder Daten von ready2order. **Keine** Verbindung zu bestehenden Kassen-Projekten. Alle Stammdaten (Café Beispiel, Artikel, Preise, Konten) sind frei erfunden.

## Start

`index.html` im Browser öffnen. Es gibt keinen Server und keine Installation.

Demo-Konten (Name/PIN): Leitung 1234 · Kasse 1111 · Service 2222 · Küche 3333

## Module

- Übersicht mit Kennzahlen und offenen Rechnungen
- Tische mit Bereichen, Umbuchen und Zusammenlegen
- Karte mit Kategorien und Suche (frei erfundene Artikel/Preise)
- Bestellen mit Warenkorb, Menge, Notiz, Gäste-Split
- Zahlung: Bar, Karte, Terminal, Apple Pay, Google Pay, Handy-zu-Handy, Trinkgeld, Teilzahlung, Wechselgeld
- Bon im 80-mm-Layout, Drucken über den Browser
- Küche/Theke mit Ticketansicht und „Abgeholt"
- Schicht mit Wechselgeld, Z-Bericht und Kassensturz
- Berichte: Umsatz pro Tag, Zahlungsarten, Top-Artikel, Bedienungen
- Lager mit Mindestbestand und Wareneingang
- Kunden mit Besuchshistorie und direktem „Bestellen"-Button (Rechnung wird dem Kunden zugeordnet)
- Einstellungen: Benutzer, Tische, Sicherung exportieren/importieren, Zurücksetzen

## Technik

- Reines HTML/CSS/JavaScript ohne Framework und ohne externe Abhängigkeiten
- Zustand im `localStorage`, Anmeldung im `sessionStorage`
- Keine Netzwerkaufrufe, keine echten Zahlungen, kein Upload
- Rechenlogik in `js/core.js`, Tests mit `npm test`

## Grenzen

Kein TSE, keine Steuervorschriften, keine echten Zahlungsdienste, keine Mehrgeräte-Synchronisation, keine Cloud. Nur eine lokale Demo.

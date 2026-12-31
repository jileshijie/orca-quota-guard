# Quota Guard

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

Ein Orca-Plugin, das lokale Modell-Nutzungsdaten (`orca-usage-readings.json`) überwacht und automatisierte Agent-Starts sowie Prompts blockiert, sobald das verbleibende Kontingent auf oder unter einen konfigurierbaren Schwellenwert fällt (Standard: **10 % verbleibend** / 90 % verbraucht).

Antigravity zeigt für Gemini und Claude / GPT getrennte 5-Stunden- und Wochenkontingente. Aufgebrauchte Kontingente stehen oben.

## Kontingente in der Seitenleiste ablesen

Öffne **Quota Guard** in der rechten Seitenleiste von Orca. Stelle den Schwellenwert mit dem Schieberegler ein und klicke auf **刷新** (Aktualisieren), um die neuesten lokalen Daten zu laden.

Die Prozentangaben rechts zeigen das **Restkontingent**, die Balken den **Verbrauch**. Im Beispiel sind für Claude / GPT im 5-Stunden-Fenster noch 80 % verfügbar. Das **Wochenkontingent ist aufgebraucht**, weshalb der Schutz greift. Unter jedem Balken steht der Zeitpunkt der nächsten Rücksetzung. Gemini hat noch 40 % des Wochenkontingents.

![Beispiel mit aufgebrauchtem Wochenkontingent für Claude / GPT und separaten Gemini-Werten](docs/images/quota-guard.png)

## Funktionen

- **Automatische Schutz-Hooks**: Nutzt `agent.launch.before` und `agent.prompt.before` (mit `onError: "pass"`, damit Plugin-Fehler Orca niemals blockieren).
- **Auswahl des aktuellsten Kontos**: Verfolgt pro Anbieter und Zeitfenster das zuletzt erfasste Konto (nicht `default`), damit alte, erschöpfte Konten keine Fehlalarme auslösen.
- **Seitenleisten-Panel & Statusleiste**: Zeigt aktive Zeitfenster, Verbrauchsbalken, Ein-/Aus-Schalter, Schwellenwert-Schieberegler (1 %–50 %) und manuelle Aktualisierung.
- **Konfigurierbare Einstellungen**: Unter **Settings → Plugins → Quota Guard**:
  - `minRemainingPercent` (Standard `10`, Bereich `1`–`50`)
  - `providerFilter` (`all`, `antigravity`, `codex`, `claude`, `copilot`)
  - `actionMode` (`block` blockieren & benachrichtigen oder `notify` nur benachrichtigen)
  - `includeSession` / `includeWeekly` (Standard `true`)
  - `pollIntervalSeconds` (Standard `60`, Bereich `15`–`600`)
- **Befehle**: `Quota Guard: Refresh Usage`, `Quota Guard: Toggle Guard`.

## Installation

```sh
orca plugin install jileshijie/orca-quota-guard
```

## Berechtigungen

- **Ausführungsprofil**: `trusted-worker` (läuft in einem separaten Node.js-Prozess, um die lokale Datei `orca-usage-readings.json` zu lesen und Schutz-Hooks auszuführen).
- **Fähigkeiten**:
  - `storage:own`: Speichert den Schalterzustand und deduplizierte Benachrichtigungsschlüssel.
  - `settings:own`: Liest und aktualisiert die Plugin-Einstellungen.
  - `notifications:show`: Sendet Desktop-Benachrichtigungen beim Erreichen des Schwellenwerts.

## Einschränkungen

- Orca-Hooks fangen niemals manuell von Menschen eingegebene Prompts ab, sondern nur automatisierte Starts und Prompts (z. B. Orchestrierungs-Dispatches und `orca terminal send`).
- `orca-usage-readings.json` wird von Orca periodisch aktualisiert; die Messwerte können einige Minuten verzögert sein.

## Entwicklung

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

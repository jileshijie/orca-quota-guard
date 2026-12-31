# Quota Guard für Orca – KI-Kontingente überwachen und automatische Anfragen blockieren

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

**Quota Guard** zeigt die verbleibenden Kontingente für Antigravity, Codex, Claude und Copilot in der Orca-Seitenleiste. Bei **10 % Restkontingent oder weniger** sendet das Plugin standardmäßig eine Desktop-Benachrichtigung und blockiert betroffene automatische Agentenstarts und Prompts. Manuelle Eingaben bleiben möglich.

## Quota Guard in Orca installieren

Voraussetzung ist Orca ab Version 1.4.248. Installiere für die abgebildete Gruppenansicht den Branch `main`. Ohne `@main` bevorzugt Orca das neueste Versions-Tag.

```sh
orca plugin install jileshijie/orca-quota-guard@main
```

Prüfe Quelle und Berechtigungen im Terminal. Wenn Orca eine Freigabe verlangt, führe den angezeigten Freigabebefehl aus. Öffne **Quota Guard** in der rechten Seitenleiste.

## Wie prüfe ich die Kontingente für Claude, GPT und Gemini in Antigravity?

Die Angaben rechts zeigen das **Restkontingent**, die Balken den **Verbrauch**. Im Beispiel sind für Claude / GPT im 5-Stunden-Fenster noch 80 % verfügbar, das Wochenkontingent ist bereits aufgebraucht. Unter jedem Balken steht, wann das Kontingent zurückgesetzt wird.

| Gruppe | Verbleibend im 5-Stunden-Fenster | Verbleibend pro Woche |
| --- | --- | --- |
| Claude / GPT | 80% | **0%** |
| Gemini | 90% | 40% |

![Beispiel mit aufgebrauchtem Wochenkontingent für Claude / GPT und separaten Gemini-Werten](docs/images/quota-guard.png)

## Warnungen und Sperren konfigurieren

Die Seitenleiste übernimmt die Sprache von Orca (Deutsch, Englisch, Japanisch oder vereinfachtes Chinesisch, sonst Englisch). Unter **Weitere Einstellungen** findest du die übersetzten Optionen. Orcas eigene Einstellungs- und Befehlsnamen bleiben Englisch. Meldungen und Sperrgründe verwenden die zuletzt synchronisierte Sprache, anfangs Englisch. Öffne das Panel nach einem Sprachwechsel erneut, um sofort zu synchronisieren.

Unter **Modellgrenzen** eine Antigravity-Familie (Gemini, Claude oder GPT) oder einen eigenständigen Anbieter (Codex, Claude Code oder Copilot) wählen, 1–50 % einstellen und **Speichern** drücken. Für **Einzelmodell** die vollständige Antigravity-ID aus `--model` eingeben, etwa `gemini-4-neon-high`. Einzelregeln haben Vorrang vor Familienwerten und dem Standard. **Zurücksetzen** entfernt eine Regel.

Bei 15 % für Claude und 3 % für GPT lösen 8 % Restkontingent eine Warnung aus. Ein expliziter Claude-Start wird blockiert, GPT bleibt verfügbar. Das Kontingent bleibt gemeinsam. Die Regeln begrenzen keine Tokens pro Anfrage.

**Settings → Plugins → Quota Guard**

| Einstellung | Standard | Funktion |
| --- | --- | --- |
| `minRemainingPercent` | `10` | Schwellenwert für das Restkontingent (1–50 %) |
| `providerFilter` | `all` | Überwachte Anbieter (`all`, `antigravity`, `codex`, `claude`, `copilot`) |
| `actionMode` | `block` | Blockieren und benachrichtigen, mit `notify` nur benachrichtigen |
| `includeSession` | `true` | Sitzung oder 5-Stunden-Fenster prüfen |
| `includeWeekly` | `true` | Wochenkontingent prüfen |
| `pollIntervalSeconds` | `60` | Sekunden zwischen lokalen Abfragen (15–600) |

In der Seitenleiste kannst du den Schwellenwert einstellen oder den Schutz pausieren. Die Statusleiste zeigt das niedrigste überwachte Restkontingent.

**Befehle**: `Quota Guard: Refresh Usage`, `Quota Guard: Toggle Guard`.

## Häufige Fragen

### Kann Gemini trotz aufgebrauchtem Claude / GPT-Kontingent starten?

Ja. Bei expliziter Gemini-Auswahl zählen nur überwachte Gemini-Fenster. Automatische Prompts enthalten keine aktuelle Modell-ID. Die Startauswahl wird daher nicht weiterverwendet. Bei unbekanntem Modell warnt das Plugin und lässt die Anfrage zu, sofern nicht beide Kontingente desselben Kontos alle Schwellen erreicht haben. Ohne Agentenkennung bleibt die Anfrage erlaubt. Laufende Gespräche bleiben aktiv.

### Gibt es getrennte Werte für Claude und GPT?

Die gemeinsamen Zeitfenster `3p-5h` und `3p-weekly` im Beispiel liefern keine Verbrauchswerte für einzelne Modelle.

### Warum ändert sich der Wert beim Aktualisieren nicht?

**Aktualisieren** liest die lokale Datei `orca-usage-readings.json` erneut. Orcas Messwerte können einige Minuten zurückliegen. Pro Anbieter und Zeitfenster zählt das zuletzt erfasste Konto außer `default`. Nur wenn kein anderes Konto vorliegt, gilt `default`.

## Hooks und Berechtigungen

Das Plugin prüft zwischengespeicherte Werte in `agent.launch.before` und `agent.prompt.before`, auch bei automatischen Prompts über `orca terminal send`. Bei Hook-Fehlern lässt `onError: "pass"` die Anfrage durch.

- **Ausführungsprofil**: `trusted-worker` (läuft in einem separaten Node.js-Prozess, um die lokale Datei `orca-usage-readings.json` zu lesen und Schutz-Hooks auszuführen).
- **Fähigkeiten**:
  - `storage:own`: Speichert den Schalterzustand und deduplizierte Benachrichtigungsschlüssel.
  - `settings:own`: Liest und aktualisiert die Plugin-Einstellungen.
  - `notifications:show`: Sendet Desktop-Benachrichtigungen beim Erreichen des Schwellenwerts.

[Einstellungen](orca-plugin.json) · [Kontingentprüfung](src/quota.ts) · [Worker-Hooks](src/worker.ts)

## Entwicklung

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

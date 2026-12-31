# Quota Guard

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

An Orca plugin that monitors local model usage readings (`orca-usage-readings.json`) and blocks automated agent launches and prompts when remaining quota drops to or below a configurable threshold (default: **10% remaining** / 90% used).

Antigravity shows separate Gemini and Claude / GPT quota groups with 5-hour and weekly balances. Exhausted windows appear first.

## Features

- **Automatic Guard Hooks**: Uses `agent.launch.before` and `agent.prompt.before` (with `onError: "pass"` so plugin errors never stall Orca).
- **Latest-Account Selection**: Per provider and window, tracks the most recently sampled non-`default` account so stale, drained accounts do not trigger false positives.
- **Sidebar Panel & Status Bar**: Shows active usage windows, remaining percentage progress bars, enable/pause toggle, threshold slider (1%–50%), and manual refresh.
- **Configurable Settings**: Under **Settings → Plugins → Quota Guard**:
  - `minRemainingPercent` (default `10`, range `1`–`50`)
  - `providerFilter` (`all`, `antigravity`, `codex`, `claude`, `copilot`)
  - `actionMode` (`block` or `notify`)
  - `includeSession` / `includeWeekly` (`true` by default)
  - `pollIntervalSeconds` (default `60`, range `15`–`600`)
- **Commands**: `Quota Guard: Refresh Usage`, `Quota Guard: Toggle Guard`.

## Install

```sh
orca plugin install jileshijie/orca-quota-guard
```

## Permissions

- **Execution profile**: `trusted-worker` (runs in a separate Node.js process to read local `orca-usage-readings.json` and execute guard hooks).
- **Capabilities**:
  - `storage:own`: Persist guard toggle state and deduplicated alert keys.
  - `settings:own`: Read and update plugin settings.
  - `notifications:show`: Send desktop alerts when quota crosses the threshold.

## Limitations

- Orca hooks never intercept prompts typed manually by a human; only automated launches and prompts (such as orchestration dispatches and `orca terminal send`) are hooked.
- `orca-usage-readings.json` is sampled periodically by Orca, so readings may lag by a few minutes.

## Development

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

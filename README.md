# Quota Guard

An Orca plugin that monitors local model usage readings (`orca-usage-readings.json`) and blocks automated agent launches and prompts when remaining quota drops to or below a configurable threshold (default: **10% remaining** / 90% used).

一个 Orca 插件：定时读取本机 `orca-usage-readings.json`，当剩余额度低于或等于设定阈值（默认 **10%**，即已用 ≥ 90%）时，拦截自动启动 Agent 和自动提交 Prompt，并发送桌面通知。

## Features

- **Automatic Guard Hooks**: Uses `agent.launch.before` and `agent.prompt.before` (with `onError: "pass"` so plugin errors never stall Orca).
- **Latest-Account Selection**: Per provider + window, tracks the most recently sampled non-`default` account so stale, drained accounts do not cause false positives.
- **Sidebar Panel & Status Bar**: Displays active usage windows, remaining percentage progress bars, enable/pause switch, threshold slider (1%–50%), and manual refresh.
- **Configurable Settings**: In **Settings → Plugins → Quota Guard**:
  - `minRemainingPercent` (default `10`, range `1`–`50`)
  - `providerFilter` (`all`, `antigravity`, `codex`, `claude`, `copilot`)
  - `actionMode` (`block` or `notify`)
  - `includeSession` / `includeWeekly` (`true` by default)
  - `pollIntervalSeconds` (default `60`, range `15`–`600`)
- **Commands**: `Quota Guard: Refresh Usage`, `Quota Guard: Toggle Guard`.

## Install

```sh
orca plugin install samons/orca-quota-guard
```

## Permissions

- **Execution profile**: `trusted-worker` (runs in a separate Node.js process to read local `orca-usage-readings.json` and run guard hooks).
- **Capabilities**:
  - `storage:own`: Persist guard toggle state and deduplicated alert keys.
  - `settings:own`: Read and update plugin settings.
  - `notifications:show`: Send desktop alerts when quota crosses the threshold.

## Limitations

- Orca hooks never intercept prompts typed manually by a human; only automated launches and prompts (e.g. orchestration dispatches, `orca terminal send`) are hooked.
- `orca-usage-readings.json` is sampled periodically by Orca, so readings may lag by a few minutes.

## Development

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

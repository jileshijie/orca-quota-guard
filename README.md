# Quota Guard for Orca – AI quota monitoring and automatic prompt blocking

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

**Quota Guard** shows remaining Antigravity, Codex, Claude and Copilot quotas in Orca’s sidebar. By default, when a monitored balance reaches **10% or less**, the plugin sends a desktop alert and blocks matching automated agent launches and prompts. Manually typed prompts still go through.

## How to install Quota Guard in Orca

Use Orca 1.4.248 or later. Install from `main` for the grouped Antigravity panel shown below. Without `@main`, Orca prefers the latest version tag.

```sh
orca plugin install jileshijie/orca-quota-guard@main
```

Review the source and permissions in the terminal. If approval is required, run the approval command Orca prints. Open **Quota Guard** in the right sidebar.

## How to check Claude, GPT and Gemini quotas in Antigravity

Badges show **remaining quota** and bars show **usage**. In this example, Claude / GPT has 80% left in the 5-hour window but has exhausted its weekly quota. Check the reset time under each bar before retrying.

| Quota group | 5-hour balance | Weekly balance |
| --- | --- | --- |
| Claude / GPT | 80% | **0%** |
| Gemini | 90% | 40% |

![Quota Guard demo with an exhausted Claude / GPT weekly quota and separate Gemini balances](docs/images/quota-guard.png)

## How to configure quota alerts and blocking

The sidebar follows Orca’s language (English, Simplified Chinese, Japanese or German, with English as the fallback). Use **More settings** in the sidebar for localized controls. Orca’s native settings and command titles stay in English. Alerts and blocking messages use the last language synced by the panel, initially English. Reopen the panel after switching languages to sync immediately.

**Settings → Plugins → Quota Guard**

| Setting | Default | Purpose |
| --- | --- | --- |
| `minRemainingPercent` | `10` | Trigger at or below this remaining percentage (1%–50%) |
| `providerFilter` | `all` | Providers to monitor (`all`, `antigravity`, `codex`, `claude`, `copilot`) |
| `actionMode` | `block` | Block and alert, or use `notify` for alerts only |
| `includeSession` | `true` | Check session or 5-hour windows |
| `includeWeekly` | `true` | Check weekly windows |
| `pollIntervalSeconds` | `60` | Seconds between local reads (15–600) |

Use the sidebar slider to adjust the threshold or the switch to pause protection. The status bar shows the lowest monitored balance.

**Commands**: `Quota Guard: Refresh Usage`, `Quota Guard: Toggle Guard`.

## Frequently asked questions

### Why was my Antigravity task blocked when Gemini still had quota?

The panel separates Claude / GPT and Gemini. By default, the guard checks the target provider. Any monitored window at or below the threshold can block automation for that provider. Set `actionMode` to `notify` to keep receiving alerts without blocking.

### Can I see separate Claude and GPT balances?

The example uses shared `3p-5h` and `3p-weekly` windows. Those readings cannot identify usage by individual model.

### Why does refreshing show the same quota?

**Refresh** rereads Orca’s local `orca-usage-readings.json`. Samples may lag by a few minutes. For each provider and window, the plugin selects the latest non-`default` account and falls back to `default` only when necessary.

## Hooks and permissions

The plugin checks cached readings in `agent.launch.before` and `agent.prompt.before`, including automated prompts from `orca terminal send`. Hook errors pass through under `onError: "pass"`.

- **Execution profile**: `trusted-worker` (runs in a separate Node.js process to read local `orca-usage-readings.json` and execute guard hooks).
- **Capabilities**:
  - `storage:own`: Persist guard toggle state and deduplicated alert keys.
  - `settings:own`: Read and update plugin settings.
  - `notifications:show`: Send desktop alerts when quota crosses the threshold.

[Settings reference](orca-plugin.json) · [Quota logic](src/quota.ts) · [Worker hooks](src/worker.ts)

## Development

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

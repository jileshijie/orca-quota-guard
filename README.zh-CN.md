# Quota Guard

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

一个 Orca 插件：定时读取本机模型用量文件（`orca-usage-readings.json`），当剩余额度低于或等于设定阈值（默认 **10%**，即已用 ≥ 90%）时，自动拦截新启动的 Agent 和自动提交的 Prompt，并发送桌面通知。

Antigravity 按 Gemini 和 Claude / GPT 额度组分别显示 5 小时和每周余额，已耗尽的窗口排在最前。

## 如何查看额度

在 Orca 右侧栏打开 **Quota Guard**，拖动滑块设置剩余额度阈值，点击**刷新**读取最新的本地数据。

右侧标签显示**剩余比例**，进度条显示**已用比例**。下图中，Claude / GPT 的 5 小时额度还剩 80%，但**周额度已耗尽**，因此触发了保护。每条进度条下方都有对应的重置时间。Gemini 的周额度仍剩 40%。

![示例面板中 Claude / GPT 周额度已耗尽，Gemini 额度单独显示](docs/images/quota-guard.png)

## 功能特性

- **自动保护钩子（Hooks）**：通过 `agent.launch.before` 和 `agent.prompt.before` 实现拦截（配置 `onError: "pass"`，插件异常时不会卡死 Orca）。
- **按最新采样账号判定**：每个提供商 + 窗口自动选取最新采样的非 `default` 账号，避免已停用且耗尽的历史账号误触发。
- **侧边栏面板与状态栏**：展示当前活跃窗口、已用比例进度条、保护总开关、阈值滑块（1%–50%）及手动刷新按钮。
- **可配置设置项**：可在 **Settings → Plugins → Quota Guard** 中调整：
  - `minRemainingPercent`：剩余额度阈值（默认 `10`，范围 `1`–`50`）
  - `providerFilter`：监控范围（`all`、`antigravity`、`codex`、`claude`、`copilot`）
  - `actionMode`：触发动作（`block` 拦截并通知 / `notify` 仅通知）
  - `includeSession` / `includeWeekly`：是否监控 5 小时 / 周额度窗口（默认均为 `true`）
  - `pollIntervalSeconds`：轮询间隔秒数（默认 `60`，范围 `15`–`600`）
- **快捷命令**：`Quota Guard: Refresh Usage`（手动刷新）、`Quota Guard: Toggle Guard`（开关保护）。

## 安装

```sh
orca plugin install jileshijie/orca-quota-guard
```

## 权限说明

- **运行级别**：`trusted-worker`（在独立 Node.js 进程中运行，用于读取本机 `orca-usage-readings.json` 并执行保护钩子）。
- **申请的能力**：
  - `storage:own`：保存保护开关状态及已通知记录。
  - `settings:own`：读写插件自有设置。
  - `notifications:show`：在达到阈值时发送桌面通知。

## 注意事项

- Orca 的 Hook 机制不会拦截人工手动输入发送的消息，只会拦截自动启动和自动提交的 Prompt（如 orchestration 派发、`orca terminal send`）。
- `orca-usage-readings.json` 由 Orca 周期性采样写入，读数可能存在几分钟延迟。

## 开发与测试

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

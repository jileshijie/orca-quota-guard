# Quota Guard｜Orca AI 模型额度监控与自动拦截插件

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

**Quota Guard** 在 Orca 侧边栏显示 Antigravity、Codex、Claude 和 Copilot 的剩余额度。默认情况下，受监控的额度降至 **10% 或更低**时，插件会发送桌面通知，并拦截匹配的 Agent 自动启动和自动提交的提示词。手动输入不受影响。

## 如何在 Orca 安装 Quota Guard？

需要 Orca 1.4.248 或更高版本。要使用截图中的 Antigravity 分组面板，请安装 `main` 分支。省略 `@main` 时，Orca 会优先选择最新版本标签。

```sh
orca plugin install jileshijie/orca-quota-guard@main
```

核对终端列出的来源和权限。若提示需要授权，按终端给出的命令确认，再从右侧栏打开 **Quota Guard**。

## 如何查看 Antigravity 的 Claude、GPT 和 Gemini 剩余额度？

右侧标签显示**剩余比例**，进度条显示**已用比例**。下方是示例账号的读数。Claude / GPT 的 5 小时额度还剩 80%，但周额度已耗尽。查看每个窗口下方的重置时间，判断何时再试。

| 额度组 | 5 小时剩余 | 本周剩余 |
| --- | --- | --- |
| Claude / GPT | 80% | **0%** |
| Gemini | 90% | 40% |

![示例面板中 Claude / GPT 周额度已耗尽，Gemini 额度单独显示](docs/images/quota-guard.png)

## 如何设置额度提醒和自动拦截？

侧边栏跟随 Orca 界面语言，支持简体中文、英语、日语和德语，其他语言默认使用英语。展开侧边栏的**更多设置**即可使用本地化控件。Orca 原生设置和命令标题仍为英文。通知和拦截提示沿用面板上次同步的语言，首次同步前使用英文。切换语言后重新打开面板可立即同步。

**Settings → Plugins → Quota Guard**

| 设置项 | 默认值 | 作用 |
| --- | --- | --- |
| `minRemainingPercent` | `10` | 剩余比例触发阈值（1%–50%） |
| `providerFilter` | `all` | 监控范围 (`all`, `antigravity`, `codex`, `claude`, `copilot`) |
| `actionMode` | `block` | 拦截并通知，改为 `notify` 可只提醒 |
| `includeSession` | `true` | 检查会话或 5 小时额度 |
| `includeWeekly` | `true` | 检查周额度 |
| `pollIntervalSeconds` | `60` | 读取本地数据的间隔（15–600 秒） |

在侧边栏拖动滑块可调整阈值，也可以暂停保护。状态栏显示受监控窗口中的最低剩余比例。

**快捷命令**：`Quota Guard: Refresh Usage`（手动刷新）、`Quota Guard: Toggle Guard`（开关保护）。

## 常见问题

### 为什么 Gemini 还有余额，Antigravity 自动任务却被拦截？

Claude / GPT 和 Gemini 分组展示。默认设置下，插件按目标提供商检查额度。任一受监控窗口达到阈值，都可能拦截该提供商的自动任务。若只想收到提醒，把 `actionMode` 设为 `notify`。

### 能分别查看 Claude 和 GPT 的余额吗？

示例中的 `3p-5h` 和 `3p-weekly` 是共享额度窗口。仅凭这两条读数无法拆出单个模型的用量。

### 为什么刷新后额度没有变化？

点击「刷新」会重新读取 Orca 的本地文件 `orca-usage-readings.json`。Orca 的采样可能延迟几分钟。若有多个账号，每个提供商的每个窗口优先使用最新采样的非 `default` 账号，没有时才使用 `default`。

## 拦截机制与权限

插件根据缓存读数处理 `agent.launch.before` 和 `agent.prompt.before`，包括通过 `orca terminal send` 自动提交的提示词。钩子出错时按 `onError: "pass"` 放行。

- **运行级别**：`trusted-worker`（在独立 Node.js 进程中运行，用于读取本机 `orca-usage-readings.json` 并执行保护钩子）。
- **申请的能力**：
  - `storage:own`：保存保护开关状态及已通知记录。
  - `settings:own`：读写插件自有设置。
  - `notifications:show`：在达到阈值时发送桌面通知。

[配置定义](orca-plugin.json) · [额度判断](src/quota.ts) · [后台钩子](src/worker.ts)

## 开发与测试

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

# Quota Guard

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

ローカルのモデル使用量データ（`orca-usage-readings.json`）を監視し、残りクォータが設定したしきい値（デフォルト：**残り 10%** / 使用率 90%）以下になったときに、自動的なエージェントの起動とプロンプト送信をブロックする Orca プラグインです。

Antigravity の Gemini と Claude / GPT の残量を5時間枠と週間枠に分け、使い切った枠を先頭に表示します。

## サイドバーで残量を確認する

Orca の右サイドバーで **Quota Guard** を開き、スライダーで残量のしきい値を設定します。**刷新**（更新）を押すと、ローカルの最新データを読み込みます。

右側のラベルは**残量**、バーは**使用率**を示します。図の例では Claude / GPT の5時間枠は80%残っていますが、**週間枠の残量が0%** になったため保護が作動しています。各バーの下でリセット時刻を確認できます。Gemini の週間枠は40%残っています。

![Claude / GPT の週間枠を使い切り、Gemini の残量を別に表示した画面例](docs/images/quota-guard.png)

## 主な機能

- **自動保護フック**：`agent.launch.before` と `agent.prompt.before` を使用（`onError: "pass"` を指定しているため、プラグインエラーで Orca が停止することはありません）。
- **最新アカウントの自動選択**：プロバイダーおよびウィンドウごとに、最も新しくサンプリングされた `default` 以外のアカウントを追跡し、古い使い切りアカウントによる誤検知を防ぎます。
- **サイドバーパネルとステータスバー**：アクティブな使用ウィンドウ、使用率バー、保護の有効／一時停止スイッチ、しきい値スライダー（1%〜50%）、手動更新ボタンを表示します。
- **設定項目**：**Settings → Plugins → Quota Guard** で変更できます：
  - `minRemainingPercent`（デフォルト `10`、範囲 `1`〜`50`）
  - `providerFilter`（`all`、`antigravity`、`codex`、`claude`、`copilot`）
  - `actionMode`（`block`：ブロック＋通知、`notify`：通知のみ）
  - `includeSession` / `includeWeekly`（デフォルト `true`）
  - `pollIntervalSeconds`（デフォルト `60`、範囲 `15`〜`600`）
- **コマンド**：`Quota Guard: Refresh Usage`、`Quota Guard: Toggle Guard`。

## インストール

```sh
orca plugin install jileshijie/orca-quota-guard
```

## 権限について

- **実行プロファイル**：`trusted-worker`（ローカルの `orca-usage-readings.json` を読み取り、保護フックを実行するため別 Node.js プロセスで動作します）。
- **必要なケイパビリティ**：
  - `storage:own`：保護スイッチの状態や通知済みキーを保存します。
  - `settings:own`：プラグイン設定を読み書きします。
  - `notifications:show`：しきい値到達時にデスクトップ通知を表示します。

## 制限事項

- Orca のフックは人間が手動で入力・送信したプロンプトは遮断せず、自動的な起動・プロンプト送信（orchestration のディスパッチや `orca terminal send` など）のみを対象とします。
- `orca-usage-readings.json` は Orca によって定期的にサンプリングされるため、数分程度の遅延が生じる場合があります。

## 開発・テスト

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

# Quota Guard for Orca｜AI モデルの利用枠を監視して自動送信を制御

[English](README.md) · [简体中文](README.zh-CN.md) · [Deutsch](README.de.md) · [日本語](README.ja.md)

**Quota Guard** は Antigravity、Codex、Claude、Copilot の利用枠の残量を Orca のサイドバーに表示します。初期設定では監視対象の残量が **10%以下** になるとデスクトップ通知を送り、対象のエージェントの自動起動とプロンプトの自動送信をブロックします。手入力の送信には影響しません。

## Orca に Quota Guard をインストールするには？

Orca 1.4.248 以降が必要です。図のグループ表示を使うには `main` ブランチからインストールしてください。`@main` を省略すると、Orca は最新のバージョンタグを優先します。

```sh
orca plugin install jileshijie/orca-quota-guard@main
```

ターミナルで配布元と権限を確認します。承認が必要な場合は表示された承認コマンドを実行し、右サイドバーで **Quota Guard** を開きます。

## Antigravity で Claude、GPT、Gemini の残量を確認するには？

右側のラベルは**残量**、バーは**使用率**を示します。図の例では Claude / GPT の5時間枠は80%残っていますが、週間枠は使い切っています。各バーの下にリセット時刻が表示されます。

| グループ | 5時間枠の残量 | 週間枠の残量 |
| --- | --- | --- |
| Claude / GPT | 80% | **0%** |
| Gemini | 90% | 40% |

![Claude / GPT の週間枠を使い切り、Gemini の残量を別に表示した画面例](docs/images/quota-guard.png)

## 残量通知と自動ブロックの設定

サイドバーは Orca の言語設定に従います。日本語、簡体字中国語、英語、ドイツ語に対応し、その他の言語では英語を使用します。サイドバーの「その他の設定」から各項目を変更できます。Orca 本体の設定名とコマンド名は英語です。通知とブロック理由はパネルで最後に同期した言語を使い、初回同期前は英語です。言語変更後にパネルを開き直すとすぐに同期できます。

「モデル別のしきい値」で Antigravity の系列（Gemini、Claude、GPT）または個別のプロバイダー（Codex、Claude Code、Copilot）を選び、1～50% に設定して「保存」を押します。「個別モデル」では Antigravity の `--model` の完全な ID（例 `gemini-4-neon-high`）を入力します。個別、系列、既定の順で優先します。「解除」で個別の設定を消せます。

Claude が15%、GPT が3%の設定で共有枠の残量が8%になると警告が出ます。Claude を明示した起動はブロックされ、GPT は起動できます。共有枠の分割やリクエスト単位のトークン制限は行いません。

**Settings → Plugins → Quota Guard**

| 設定名 | 初期値 | 機能 |
| --- | --- | --- |
| `minRemainingPercent` | `10` | 残量のしきい値（1～50%） |
| `providerFilter` | `all` | 監視するプロバイダー (`all`, `antigravity`, `codex`, `claude`, `copilot`) |
| `actionMode` | `block` | ブロックして通知。`notify` で通知のみ |
| `includeSession` | `true` | セッション枠または5時間枠を監視 |
| `includeWeekly` | `true` | 週間枠を監視 |
| `pollIntervalSeconds` | `60` | ローカルデータの読み取り間隔（15～600秒） |

サイドバーのスライダーでしきい値を調整し、スイッチで保護を一時停止できます。ステータスバーには監視対象のうち最も低い残量が表示されます。

**コマンド**：`Quota Guard: Refresh Usage`、`Quota Guard: Toggle Guard`。

## よくある質問

### Claude / GPT の週間枠を使い切っても Gemini は使えますか？

はい。Gemini を明示して起動すると、監視対象の Gemini 枠だけを確認します。自動送信フックには現在のモデル ID がないため、起動時の指定は引き継ぎません。モデル不明時は同一アカウントの両方の枠ですべてのしきい値に達した場合だけブロックし、一部の枠だけなら警告して許可します。エージェントが不明な場合も許可します。実行中の会話は中断しません。

### Claude と GPT の残量を個別に確認できますか？

図の `3p-5h` と `3p-weekly` は共有枠です。このデータだけでは各モデルの使用量は分かりません。

### 更新しても残量が変わらないのはなぜですか？

**更新**は Orca のローカルファイル `orca-usage-readings.json` を再読込します。計測値は数分遅れる場合があります。プロバイダーと時間枠ごとに `default` 以外で直近に計測されたアカウントを優先し、該当がない場合のみ `default` を使います。

## フックと権限

`agent.launch.before` と `agent.prompt.before` でキャッシュ済みの値を確認します。`orca terminal send` による自動送信も対象です。フックのエラー時は `onError: "pass"` により処理を続行します。

- **実行プロファイル**：`trusted-worker`（ローカルの `orca-usage-readings.json` を読み取り、保護フックを実行するため別 Node.js プロセスで動作します）。
- **必要なケイパビリティ**：
  - `storage:own`：保護スイッチの状態や通知済みキーを保存します。
  - `settings:own`：プラグイン設定を読み書きします。
  - `notifications:show`：しきい値到達時にデスクトップ通知を表示します。

[設定一覧](orca-plugin.json) · [残量の判定](src/quota.ts) · [ワーカーのフック](src/worker.ts)

## 開発・テスト

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

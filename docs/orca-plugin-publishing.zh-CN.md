# Orca 社区插件提交与更新指南

适用于托管在 GitHub 上的 Orca 插件。规则核对日期为 2026-12-31。本文以 [Quota Guard](https://github.com/jileshijie/orca-quota-guard) 为例。

**首次提交**需要公开仓库、合规的插件文件、`orca-plugin` 仓库主题和一个 `vX.Y.Z` 版本标签。Orca 自动发现并检查仓库。在[提交页](https://orca.dev/plugins/add)输入仓库名可查询状态。

**后续更新**从第 2 节开始。保留仓库主题，更新清单版本，验证后推送新的版本标签。只推送到 `main` 不会更新目录。无需另建 GitHub Release。

**收录成功**以 Orca 目录显示目标版本为准。GitHub 推送成功、本地安装成功、Orca 目录收录是三个独立结果。自动收录属于社区插件，未经 Orca 团队人工审核。

## 1. 首次提交前核对官方要求

| 检查项 | 通过条件 |
| --- | --- |
| 仓库 | GitHub 公开仓库，未归档，非 Fork，未进入下架名单 |
| 清单 | 仓库根目录有 `orca-plugin.json`，`manifestVersion` 为数字 `2`，入口文件已提交 |
| 身份 | 按提交页填写 `publisher`，与仓库所有者一致。避免保留名称、冒充品牌或占用官方插件 ID |
| 许可证 | 在清单中提供 SPDX `license`，或提供 GitHub 可识别的许可证文件。建议两处一致，许可条款由权利人决定 |
| 发布内容 | 不含可执行二进制文件、原生模块、压缩包、软链接、TTF 或 OTF。允许图片、GIF、WOFF 和 WOFF2 |
| 使用与安全 | 插件免费使用，无付费墙、试用限制或授权码。允许连接用户已有的付费服务。禁止恶意代码、刻意混淆、跟踪和采集用户数据。打包产物应在仓库提供源码 |
| 展示内容 | 名称、说明和图片不得冒充其他品牌或含露骨内容。移除密钥、私人账号、真实用量及本机路径 |
| 发现与版本 | 仓库主题含 `orca-plugin`，最新版本标签形如 `v0.3.0`，对应清单版本 `0.3.0` |

封面和截图可选。在清单中声明 `cover` 时，图片比例为 16∶10，至少 800×500。`screenshots` 最多 6 张，每张至少 1280×800。README 中的窄幅侧栏图可以保留在文档中，不能直接当作符合尺寸要求的目录截图。

## 2. 核对仓库和发布身份

以下命令适用于 macOS 或 Linux 的 Bash、Zsh，在插件仓库根目录的同一终端中分段执行。复用时替换仓库名和集成分支。命令失败或结果与预期不一致时，停止后续发布步骤。

```sh
repo='jileshijie/orca-quota-guard'
branch='main'
git status -sb
git remote get-url --push origin
git fetch origin --tags
git log -1 --oneline
gh auth status
gh api user --jq .login
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
gh repo view "$repo" --json visibility,isFork,isArchived,repositoryTopics,licenseInfo
```

核对推送地址、GitHub 登录账号、提交作者和提交者。Git 提交邮箱决定提交关联的账号。若身份不对，先检查 `git config --show-origin --get user.email`。不要把包含私人邮箱的输出贴到公开工单。

**Quota Guard 的项目规则**要求使用独立工作区。推送 `main`、打版本标签、创建 Release 或替换本机运行中的插件前，核验活动账号为 `jileshijie`，并取得作者对本次对应操作的明确确认。其他仓库按各自的发布规则执行。

首次提交且缺少主题时，取得仓库修改授权后执行一次。这里添加的是 GitHub 仓库主题，与 Git 版本标签用途不同。

```sh
gh repo edit "$repo" --add-topic orca-plugin
```

## 3. 准备并验证候选版本

1. 修改[清单](../orca-plugin.json)中的 `version`，使用未发布过且高于上一版的版本号。核对最低 Orca 版本、执行方式、入口、权限和钩子。Quota Guard 的许可证见 [LICENSE](../LICENSE)。
2. 若配置、命令、钩子行为或用户可见功能改变，同步英、中、德、日四份 README。使用演示数据制作截图。
3. 检查待提交文件，运行适用的类型检查、测试和渲染检查。只暂存本次文件，执行 `git diff --cached --check` 和 `git diff --cached --stat`，核对后提交并合入本地集成分支。

Quota Guard 使用 Orca CLI、Node.js、TypeScript 和 Node 类型声明。先生成 Orca 类型。若项目的 `typeRoots` 只包含 Orca 类型，须同时指定 Node 类型目录。以下示例假设本地已安装 TypeScript 和 `@types/node`。

```sh
orca plugin types .
npx --no-install tsc --noEmit --typeRoots .orca/types,node_modules/@types --types node,orca,orca-host,orca-frame,orca-worker,orca-services,orca-testing
orca plugin validate .
orca plugin check .
orca plugin test .
orca plugin inspect .
```

确认所有命令成功、面板无渲染错误，测试覆盖改动，插件标识和权限符合预期。测试和检查会执行代码，仅对可信源码运行。官方提交页还提供了目录校验入口，在已完成依赖安装的 [Orca 源码仓库](https://github.com/stablyai/orca)根目录运行 `pnpm validate:plugin /path/to/plugin`，参数换成插件目录的真实路径。

### 检查实际准备发布的提交

以下命令读取本地集成分支的已提交内容。检查标签指向的文件，避免本机未提交文件掩盖缺失的入口或许可证。

```sh
commit=$(git rev-parse "refs/heads/$branch")
version=$(git show "${commit}:orca-plugin.json" | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).version")
tag="v$version"
printf '%s %s\n' "$tag" "$commit"
git log --oneline "origin/$branch..$commit"
git ls-tree -r "$commit" | awk '$1 == "120000" || $1 == "160000"'
git tag --list "$tag"
git ls-remote --tags origin "refs/tags/$tag"
```

预期版本号为三段数字，变更列表只含计划发布的内容。检查软链接和子模块的命令应无输出，两个标签查询也应无输出。已存在的标签先核对，切勿移动或覆盖。

如主工作区有未跟踪的软链接，可使用全新的临时工作区复核已提交快照。保留原工作区文件。

```sh
review_dir=$(mktemp -d)
git worktree add --detach "$review_dir/candidate" "$commit"
(
  cd "$review_dir/candidate" &&
  orca plugin validate . &&
  orca plugin check . &&
  orca plugin test . &&
  orca plugin release-entry .
)
```

核对输出的版本、提交号和内容哈希，记录实际运行的检查。如需清理，确认临时工作区无改动后执行 `git worktree remove "$review_dir/candidate"`。检查失败时先保留现场。

## 4. 推送并核对远端

下列命令仅适用于已获授权、允许直接推送的仓库。若仓库要求拉取请求，先完成合并，重新核对合并后的提交，再按仓库流程打标签。

```sh
git tag -a "$tag" "$commit" -m "Quota Guard $tag"
git push --atomic origin "${commit}:refs/heads/${branch}" "refs/tags/$tag"
```

原子推送保证本次分支和标签更新一起成功或一起失败。失败时先核对远端状态、权限和分支保护，勿强制推送。若本地标签已创建，先确认指向正确再重试推送。

```sh
git ls-remote origin "refs/heads/$branch" "refs/tags/$tag" "refs/tags/$tag^{}"
gh api "repos/$repo/contents/orca-plugin.json?ref=$tag" --jq .content |
  node -e "const m=JSON.parse(Buffer.from(require('fs').readFileSync(0,'utf8'),'base64').toString()); console.log(m.id,m.publisher,m.version,m.license)"
gh repo view "$repo" --json repositoryTopics,licenseInfo,visibility
printf 'https://orca.dev/plugins/%s\n' "$repo"
```

附注标签会显示两个哈希。带 `^{}` 的行才是它指向的提交，应等于本次记录的 `commit`。对照标签中的清单核实发布者、版本和许可证。

## 5. 查询收录状态与排障

打开 [Quota Guard 状态页](https://orca.dev/plugins/jileshijie/orca-quota-guard)，或在[提交页](https://orca.dev/plugins/add)输入自己的 `owner/repo`。先读页面标明的检查版本，再看失败原因。当前页面提示索引器每 30 分钟检查一次，实际更新时间以页面为准。

| 看到的结果 | 下一步 |
| --- | --- |
| 页面仍显示旧标签 | 核对新标签在远端存在且版本更高，保留推送时间，等下一轮索引后复查。不要因旧错误重复发版 |
| 新标签显示 No licence | 检查该标签中的 SPDX 标识或许可证文件。修正后递增版本并推新标签 |
| 清单或入口校验失败 | 在该标签的干净工作区重现错误，检查大小写、入口、已提交文件及不允许的文件类型 |
| 多轮索引后仍不更新 | 核对主题、可见性、归档及 Fork 状态，保存状态页、标签链接、提交号、检查时间和脱敏错误，向 Orca 反馈 |
| 已展示目标版本 | 记录目录链接和版本。社区插件显示未人工审核或完整访问权限时，结合执行方式核对权限说明 |

收录后可在独立测试环境用 `orca plugin install "${repo}@${tag}"` 验证指定版本。授权前核对来源、权限和插件标识。本机已有 `local.quota-guard` 时，仓库版本可能使用 `jileshijie.quota-guard`，同时启用会出现两套保护钩子。先制定配置迁移方案并取得授权。

## 6. 本次实例与复用记录

2026-12-31 核对时，Orca 页面检查的是 `v0.1.0`，报缺少许可证。`v0.2.1` 已补 MIT 和发布者信息。GitHub 上的 [v0.3.0](https://github.com/jileshijie/orca-quota-guard/tree/v0.3.0) 指向 `6126a60`，GitHub 已识别 MIT。该次核对尚未看到目录对新版的检查结果。

每次发布复制以下记录，分别填写发布和收录结果。

```text
仓库 / 发布账号 / 授权范围：
版本标签 / 提交号 / 内容哈希：
清单、入口、许可证、主题和权限核对：
执行的校验命令、结果及未覆盖项：
推送时间与时区 / 远端标签链接：
目录状态页 / 最近检查版本 / 检查时间：
是否已收录目标版本 / 待办：
```

## 官方资料

- [Orca 插件提交页](https://orca.dev/plugins/add)
- [插件收录政策](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-listing-policy.md)
- [插件开发文档](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md)

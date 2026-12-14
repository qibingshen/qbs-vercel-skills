# qbs-vercel-skills

用 Git 管理个人 Skill 源码，用 [Vercel Skills CLI](https://github.com/vercel-labs/skills) 安装到 Codex。每个 Skill 放在 `skills/<名称>/` 里，入口为 `SKILL.md`。以下示例使用 PowerShell、Node.js 22.20+ 和 CLI 1.11.0。

## 导入已有 Skill

在仓库根目录运行下面的命令。把 `my-skill` 换成你选中的目录名。如果来源是 `~/.agents/skills`，相应修改第一行的路径。

```powershell
$source = Join-Path $env:USERPROFILE '.codex\skills\my-skill'
$destination = Join-Path '.\skills' (Split-Path -Leaf $source)
if (Test-Path -LiteralPath $destination) { throw "目录已存在 $destination" }
Copy-Item -LiteralPath $source -Destination $destination -Recurse
```

检查复制过来的脚本、资源和配置。确保 `SKILL.md` 开头的 `name` 与目录名一致，`description` 说明用途和触发场景。提交前检查是否包含密钥或私有配置。

## 新建 Skill

在仓库根目录执行，随后编辑生成的 `skills/my-skill/SKILL.md`。

```powershell
Push-Location .\skills
try { npx.cmd --yes skills@1.11.0 init my-skill } finally { Pop-Location }
```

## 查看仓库中的 Skill

添加第一个 Skill 后，在仓库根目录运行。空仓库会提示找不到 Skill。

```powershell
npx.cmd --yes skills@1.11.0 add . --list --no-telemetry
```

## 从 GitHub 安装

将第一个 Skill 推送到 [qibingshen/qbs-vercel-skills](https://github.com/qibingshen/qbs-vercel-skills) 后，在目标项目中运行以下命令。先查看可用名称，再把 `my-skill` 换成要安装的名称。

```powershell
npx.cmd --yes skills@1.11.0 add qibingshen/qbs-vercel-skills --list --no-telemetry
npx.cmd --yes skills@1.11.0 add qibingshen/qbs-vercel-skills -s my-skill -a codex -p --no-telemetry
```

## 从本地安装和同步

在目标项目根目录运行。将 `$repo` 设为本仓库的本地路径，把 `my-skill` 换成实际名称。更新时先在本仓库修改源码，再重新执行 `add`，它会覆盖目标项目中的同名安装副本。

```powershell
$repo = 'D:\path\to\qbs-vercel-skills'
npx.cmd --yes skills@1.11.0 add $repo -s my-skill -a codex -p --no-telemetry
npx.cmd --yes skills@1.11.0 list -a codex
```

要在所有项目中使用，安装时把 `-p` 换成 `-g`，查看时用 `list -g -a codex`。

# qbs-vercel-skills

在仓库根目录运行以下命令，使用 [Vercel Skills CLI](https://github.com/vercel-labs/skills) 集中管理 Codex Skills。需要 PowerShell、Git、Node.js 22.20+ 和 npm。首次下载需要联网。

## 安装前检查

以下命令只读取本机文件，不联网、不安装、不登记副本。建议先运行 `doctor`，根据 `status` 查看已有版本，再用 `plan` 预览所需分组。

| 命令 | 查看内容 |
| --- | --- |
| `npm.cmd run doctor` | 检查环境、来源和分组、锁文件、依赖关系、已安装内容、个人 Skill 重名及未完成事务 |
| `npm.cmd run status` | 查看全局和项目的官方、社区、可选条目，区分已匹配、未安装、待更新和冲突 |
| `npm.cmd run plan` | 预览默认官方组的全局安装，列出新增、更新、首次登记和冲突项 |
| `npm.cmd run plan -- nextjs database` | 预览 Next.js 和数据库组，可用 `npm.cmd run skills:install -- nextjs database` 执行 |
| `npm.cmd run plan -- --local ui` | 预览项目级官方 UI，可用 `npm.cmd run skills:local -- ui` 执行 |
| `npm.cmd run status -- --global community:ui` | 只看全局社区 UI 组 |

也可使用 `skills:doctor`、`skills:status`、`skills:plan`。用 `--global` 或 `--local` 选择范围。需要机器可读输出时用 `npm.cmd run --silent plan -- --json`。发现冲突或配置错误时返回非零退出码。未安装的条目不算故障。检查范围是仓库声明的 Skills，不会运行其中的命令，也不测试外部服务的账户权限。

## 按语言全局安装

默认安装经过来源核对的官方 Skills。换电脑时需先取得包含根目录命令、`scripts/`、`skills/` 和 `AGENTS.md` 的完整工作区。尚未提交的文件需要单独复制。进入仓库根目录后，按锁定版本恢复到 `~/.agents/skills/`。

```powershell
npm.cmd run skills:install
```

也可以只安装一组。各组可以叠加。查看[按 22 个子目录整理的官方推荐和适用范围](skills/official/README.md)。

| 分组 | 官方来源 | 全局安装 |
| --- | --- | --- |
| 通用 | Anthropic 代码审查、测试规划和 GitHub CLI 工作流 | `npm.cmd run skills:common` |
| 数据库 | Redis 数据建模、连接池、集群和搜索 | `npm.cmd run skills:database` |
| 运维 | Docker 项目初始化、镜像构建优化和 Compose | `npm.cmd run skills:devops` |
| 前端 | 仅选用 [React 官方文档仓库的 react-expert](https://github.com/reactjs/react.dev/blob/main/.claude/skills/react-expert/SKILL.md)，用于研究 React API、用法和边界条件 | `npm.cmd run skills:frontend` |
| Next.js | [Next.js 团队](https://github.com/vercel/next.js/tree/canary/skills) 的开发验证、性能诊断和客户端包体积分析 | `npm.cmd run skills:nextjs` |
| Java | 官方组暂时留空，运行时不安装任何内容。Spring Boot 单独使用[社区分组](#spring-boot-社区分组) | `npm.cmd run skills:java` |
| Node.js | [NestJS](https://github.com/nestjs/agent-skills) 的框架基础、功能开发、认证、数据和测试 | `npm.cmd run skills:nodejs` |
| Python | [FastAPI](https://github.com/fastapi/fastapi/tree/master/fastapi/.agents/skills/fastapi) 的 `fastapi` | `npm.cmd run skills:python` |
| UI 与原型 | Anthropic 设计与研究，Figma 设计稿、原型、FigJam、图表、规格文档及录屏交互分析 | `npm.cmd run skills:ui` |

默认官方清单含 31 个技术团队维护的专项和 6 个 Anthropic 通用工具。代码审查与测试规划归入 `common`，其余 4 个设计工具归入 `ui`。只要 React 时选 `frontend`，单独安装 Next.js 时选 `nextjs`。两组可同时选择。

[根目录的 package.json](package.json) 提供命令入口。[安装脚本](scripts/installer.mjs) 按来源和分组选取依赖，用 CLI 1.11.0 在临时用户或临时项目中下载锁定版本。全局安装保留 Vercel 的 `~/.agents/.skill-lock.json` 和无关条目。

下载 Next.js、React 文档或 Spring Boot 社区分组的来源仓库时，安装脚本在临时环境中使用 Git 稀疏检出，减少下载量。若同批包含仓库根目录的 Skill，则恢复完整检出。这些仓库和 Huashu Design 的 Git 超时默认为 30 分钟，已设置的 `SKILLS_CLONE_TIMEOUT_MS` 优先。

查看全局列表，或在管理仓库恢复项目级副本：

```powershell
npx.cmd --yes skills@1.11.0 list -g -a codex
npm.cmd run skills:local
```

仅在当前项目安装指定分组时，在 `--` 后写组名。例如 `npm.cmd run skills:local -- nextjs`，或 `npm.cmd run skills:local -- database devops ui`。

`skills:local` 将默认官方依赖恢复到仓库根目录的 `.agents/skills/`。恢复锁只在隔离的临时目录生成。仓库根目录已有的 `skills-lock.json` 会保留，且不参与恢复。

### 冲突保护和失败恢复

1. 首次管理已有副本时，安装命令只登记内容匹配且无额外未校验文件的目录。全局还需匹配 Vercel 的来源、路径和提交。登记写入对应范围的 `.agents/.qbs-skills.json`，保留完整文件指纹。建议在升级锁文件前先登记当前已安装的分组。
2. 遇到同名未知副本、个人修改、目录链接或来源不符时，整批停止。先查看 `status` 给出的路径，备份并移开需保留的副本或恢复原先登记的版本，再重新预览。不会自动删除或覆盖冲突内容。
3. 新版本先在隔离目录验证内容、配套资料和依赖链接。全部通过后才替换目标目录和安装记录。写入失败会回滚。进程意外退出后，重跑安装命令可处理未完成的事务。若其他进程同时修改了目标，脚本会保留 `.agents/.qbs-transaction/` 供人工核对，请勿直接删除。

这些保护适用于本仓库的 `npm run skills:*` 安装命令。单独运行 `npx skills add/update/remove` 会直接操作 CLI 管理的目录，可能令已有登记失效。可用 `npm.cmd test` 离线运行回归测试。

## Spring Boot 社区分组

`community:springboot` 只选下表前三项。默认官方安装、`java` 和 `community:ui` 都不会选中这些 Skill。

| Skill | 用途 | 选择方式 |
| --- | --- | --- |
| [java-springboot](https://github.com/github/awesome-copilot/blob/10d8b11c62048818579ad4052e5b82b1e9af7f38/skills/java-springboot/SKILL.md) | 在已有 Spring Boot 3/4 项目中开发、审查接口和配置 | 组内默认 |
| [spring-boot-testing](https://github.com/github/awesome-copilot/blob/10d8b11c62048818579ad4052e5b82b1e9af7f38/skills/spring-boot-testing/SKILL.md) | 测试切片、MockMvc 和集成测试。按项目版本选用示例 | 组内默认 |
| [springboot-patterns](https://github.com/affaan-m/ECC/blob/6ad93f9db65b2be04b0be52e661f8bb9d7564a10/skills/springboot-patterns/SKILL.md) | 分层设计、缓存、异步和日志模式 | 组内默认 |
| [spring-boot-engineer](https://github.com/Jeffallan/claude-skills/blob/06f89ecb6b66044e720cc2d8c082546ee1c1e038/plugin/skills/spring-boot-engineer/SKILL.md) | Spring Boot 工程配置，包含 JPA、Spring Security 等示例 | 单独选用 |

在仓库根目录预览、安装和核对当前项目的分组。

```powershell
npm.cmd run plan -- --local community:springboot
npm.cmd run skills:local -- community:springboot
npm.cmd run status -- --local community:springboot community:spring-boot-engineer
```

仅当需要可选项时，运行 `npm.cmd run skills:local -- community:spring-boot-engineer`。需要全局安装时，三项分组入口为 `npm.cmd run skills:community:springboot`，可选项入口为 `npm.cmd run skills:community:springboot:engineer`。

已有 MyBatis-Plus 模块沿用原有 Mapper、XML、事务和数据权限。涉及更换持久层、鉴权或监控时，先遵循[项目安全规则](AGENTS.md)。安装本身不会启动服务、变更应用依赖或连接数据库。

## UI 设计与交互原型

在仓库根目录执行 `npm.cmd run skills:ui` 安装官方 UI 组。Figma 文件操作依赖已获授权的 Figma MCP。安装 Skill 不会配置 MCP、登录或上传设计文件。

| Skill | 来源 | 适合的任务 |
| --- | --- | --- |
| [设计与研究](https://github.com/anthropics/knowledge-work-plugins/tree/main/design/skills) · `design-system`、`design-critique`、`user-research` | Anthropic 官方 | 审查组件规范、评估界面、规划用户访谈 |
| [Figma](https://github.com/figma/mcp-server-guide/tree/main/skills) · `figma-use`、`figma-generate-design`、`figma-add-prototyping`、`figma-design-to-code` | Figma 官方 | 操作画布、生成页面、设置原型交互和还原设计稿 |
| [Figma 配套资料](skills/official/README.md#figma-配套资料) · `figma-generate-library`、`figma-code-connect`、`figma-3d-transforms`、`figma-use-motion`、`figma-use-slides` | Figma 官方 | 补齐组件库、代码映射、3D、动效和演示稿的跨目录引用 |
| [FigJam 与规格文档](https://github.com/figma/mcp-server-guide/tree/main/skills) · `figma-use-figjam`、`figma-generate-diagram`、`figma-spec` | Figma 官方 | 编辑白板、绘制流程图和架构图、编写规格说明 |
| [录屏分析](https://github.com/figma/mcp-server-guide/tree/main/workflow-skills/video-interaction-mapper) · `video-interaction-mapper` | Figma 官方 | 从录屏提取关键界面与交互状态，在 Figma 中标注 |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) · `ui-ux-pro-max` | 社区 | 查询配色、排版、布局和交互规范，确定设计系统 |
| [Huashu Design](https://github.com/alchaincyf/huashu-design) · `huashu-design` | 社区 | 制作可点击的高保真原型，演示页面跳转和操作反馈 |
| [Frontend Design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) · `frontend-design` | Anthropic 官方 | 把视觉方案实现为前端页面和组件 |

只恢复两项社区 UI Skill 时运行 `npm.cmd run skills:community:ui`。要同时恢复官方和社区 UI 组，运行 `npm.cmd run skills:ui:all`。默认的 `skills:install` 和 `skills:local` 均跳过社区组。

Huashu Design 的素材较大，首次下载可能需要几分钟。[可选的云端评审](https://github.com/alchaincyf/huashu-design/blob/master/SECURITY.md)需要另行授权，安装命令不会调用它。

## 按需启用 NestJS 生产配置

`nestjs-production` 的来源、提交号和 SHA-256 单独保存在 [可选版本清单](skills/official/optional.json)。默认全局安装、Node.js 分组和项目恢复均跳过该项。需要时单独全局安装：

```powershell
npm.cmd run skills:nodejs:production
```

手动启用后会持续可用。要再次停用，执行以下命令：

```powershell
npx.cmd --yes skills@1.11.0 remove nestjs-production -g -a codex -y
```

## 统一安全规则

[AGENTS.md](AGENTS.md) 约定了监控、账号关联、MCP 配置、数据外发、云部署和鉴权变更的授权范围。新建 NestJS 项目时默认跳过 Observe。启用生产配置 Skill 也需单独遵守这些授权要求。

在其他电脑上，将规则合并到 Codex 用户目录里的 `AGENTS.md`（默认 `~/.codex/AGENTS.md`），再开启新会话。已有非空 `AGENTS.override.md` 时优先使用该文件。规则由 Codex 作为行为指引读取，实际权限由沙箱、审批和服务端权限控制。

## 来源与版本管理

每类来源共用一套依赖声明和版本锁。`groups.json` 中的 `owner/repo` 匹配该仓库已声明的全部 Skill。`owner/repo@skill-name` 只匹配一项，适合在不同分组中使用同一仓库的不同 Skill。重复选中的条目只安装一次。

| 来源 | 依赖声明 | 版本锁 | 分组 |
| --- | --- | --- | --- |
| 官方 | [package.json](skills/official/package.json) | [skills-lock.json](skills/official/skills-lock.json) | [groups.json](skills/official/groups.json) |
| 社区 | [package.json](skills/community/package.json) | [skills-lock.json](skills/community/skills-lock.json) | [groups.json](skills/community/groups.json) |

外部 Skill 的安装副本由 Git 忽略。`skills/personal/` 保存个人编写的源文件。[官方可选锁](skills/official/optional.json)和[社区可选锁](skills/community/optional.json)分别保存可选项的来源、提交、路径和内容哈希。社区可选项在 `skills/community/package.json` 的 `optionalSkills` 中单独声明，由根目录脚本校验。更新这些项时需同步核对可选锁，常规 Vercel CLI 同步只处理 `skills` 中的依赖。

新增时先核实发布方，默认在目标 `groups.json` 和同目录 `package.json` 的 `skills` 数组中都写完整的 `owner/repo@skill-name`。仅在明确需要整仓绑定时，才在分组里使用 `owner/repo`。例如通用组使用 `anthropics/knowledge-work-plugins@code-review`，避免选中同仓库的设计工具。

[dependencies.json](skills/official/dependencies.json) 声明跨目录依赖，选择单项时也会递归补齐并去重。存在关联的项需要保持同一提交。[resources.json](skills/official/resources.json) 单独锁定 Anthropic 和 Figma 的配套文档。升级涉及这些资料的 Skill 时需同步更新对应提交、链接和哈希。请在对应来源目录内生成或更新版本锁。以下以官方目录为例，操作社区依赖时将目录换成 `.\skills\community`。

```powershell
Push-Location .\skills\official
try {
    npx.cmd --yes skills@1.11.0 sync -a codex -y --no-frozen-lockfile --no-cleanup --no-telemetry
} finally {
    Pop-Location
}
```

单独升级 FastAPI 时，先在官方目录恢复当前锁定版本，再更新该项。

```powershell
Push-Location .\skills\official
try {
    npx.cmd --yes skills@1.11.0 install --frozen-lockfile -a codex --no-telemetry
    if ($LASTEXITCODE -eq 0) {
        npx.cmd --yes skills@1.11.0 update fastapi -p -y --no-telemetry
    }
} finally {
    Pop-Location
}
```

核对锁文件中的来源、提交和内容哈希，在根目录运行对应分组命令，例如 `npm.cmd run skills:python` 或 `npm.cmd run skills:community:ui`。回退时恢复对应来源的声明、分组和锁文件，再执行安装命令。

## 安装自己编写的 Skills

下方命令只扫描 `skills/personal/` 中的自编源码。添加第一个匹配的 `SKILL.md` 后，可将对应分组全局安装到 Codex。重新运行同一条命令可同步本地修改，并覆盖同名安装副本。

| 分组 | skills/personal 下的目录 | 子目录 | 全局安装到 Codex |
| --- | --- | --- | --- |
| Java | `java/` | `springboot`、`mybatis-plus`、`maven` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "java-*" -a codex -g -y --no-telemetry` |
| Node.js | `nodejs/` | `nestjs`、`express` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "nodejs-*" -a codex -g -y --no-telemetry` |
| Python | `python/` | `fastapi`、`django` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "python-*" -a codex -g -y --no-telemetry` |
| 前端 | `frontend/` | `vue`、`react`、`nextjs` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "frontend-*" -a codex -g -y --no-telemetry` |
| UI 与原型设计 | [ui/](skills/personal/ui/) | [六类 UI 工作](#ui-子目录) | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "ui-*" -a codex -g -y --no-telemetry` |
| 数据库 | `database/` | `mysql`、`redis` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "database-*" -a codex -g -y --no-telemetry` |
| 运维 | `devops/` | `docker`、`nginx` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "devops-*" -a codex -g -y --no-telemetry` |
| 通用工具 | `common/` | `git`、`code-review` | `npx.cmd --yes skills@1.11.0 add ./skills/personal -s "common-*" -a codex -g -y --no-telemetry` |

### UI 子目录

在 `skills/personal/ui/` 下按主要交付物归类。下表中的名称模式用于筛选自编 Skill。

| 子目录 | 主要用途 | 名称模式 |
| --- | --- | --- |
| [ux-design](skills/personal/ui/ux-design/) | 用户任务、业务流程、信息架构 | `ui-ux-design-*` |
| [wireframe](skills/personal/ui/wireframe/) | 低保真线框图、页面结构与布局 | `ui-wireframe-*` |
| [prototype](skills/personal/ui/prototype/) | 高保真交互原型，演示跨页导航、表单校验和状态变化 | `ui-prototype-*` |
| [visual-design](skills/personal/ui/visual-design/) | 配色、字体、视觉层次和界面风格 | `ui-visual-design-*` |
| [design-system](skills/personal/ui/design-system/) | 设计令牌、组件规范和复用模式 | `ui-design-system-*` |
| [figma](skills/personal/ui/figma/) | Figma 文件、组件、原型连线和设计交付 | `ui-figma-*` |

## 目录和命名

每个 Skill 放在 `skills/personal/<分组>/<子类>/<完整名称>/` 中。CLI 的 `-s` 匹配 `SKILL.md` 开头的 `name`。请让名称以分组和子类开头，与最后一级目录同名，并在仓库内保持唯一。分类目录只用于组织文件。

以下是添加 Skill 后的路径示例。

```text
skills/personal/java/springboot/java-springboot-crud/SKILL.md
skills/personal/nodejs/nestjs/nodejs-nestjs-api/SKILL.md
skills/personal/ui/prototype/ui-prototype-mobile/SKILL.md
```

例如，`ui-prototype-mobile/SKILL.md` 可以这样开头。

```yaml
---
name: ui-prototype-mobile
description: 根据页面需求生成可点击的移动端原型，适用于验证页面跳转和交互流程。
---
```

用 `"ui-*"` 选择整个 UI 组，用 `"ui-prototype-*"` 只选择交互原型。空组没有可安装项。

## 添加 Skill

### 新建

在仓库根目录运行以下命令，然后编辑生成的 `SKILL.md`，补充描述和操作步骤。

```powershell
Push-Location .\skills\personal\java\springboot
try {
    npx.cmd --yes skills@1.11.0 init java-springboot-crud
} finally {
    Pop-Location
}
```

### 导入已有 Skill

在仓库根目录运行，按实际情况替换来源和目标目录。如果来源是 `~/.agents/skills`，相应修改第一行路径。

```powershell
$source = Join-Path $env:USERPROFILE '.codex\skills\my-skill'
$destination = '.\skills\personal\nodejs\nestjs\nodejs-nestjs-api'
if (Test-Path -LiteralPath $destination) { throw "目录已存在 $destination" }
Copy-Item -LiteralPath $source -Destination $destination -Recurse
```

将副本中 `SKILL.md` 的 `name` 改为目标目录名，如 `nodejs-nestjs-api`。检查脚本及资源中的名称引用，提交前检查是否包含密钥或私有配置。

## 查看和按项目安装

在仓库根目录查看可用 Skills 和 Codex 已全局安装的 Skills。

```powershell
npx.cmd --yes skills@1.11.0 add ./skills/personal --list --no-telemetry
npx.cmd --yes skills@1.11.0 list -g -a codex
```

只想给某个项目安装时，在目标项目根目录运行。将 `$repo` 设为本仓库中 `skills/personal` 目录的路径。以下示例同时安装 Node.js 和 UI 两组自编 Skills。

```powershell
$repo = 'D:\path\to\qbs-vercel-skills\skills\personal'
npx.cmd --yes skills@1.11.0 add $repo -s "nodejs-*" "ui-*" -a codex -p -y --no-telemetry
npx.cmd --yes skills@1.11.0 list -a codex
```

## 从 GitHub 安装个人 Skills

将选定的 Skills 推送到 [qibingshen/qbs-vercel-skills](https://github.com/qibingshen/qbs-vercel-skills) 后，可在其他电脑上查看并安装已推送的分组。以下以 Java 为例。

```powershell
npx.cmd --yes skills@1.11.0 add qibingshen/qbs-vercel-skills --list --no-telemetry
npx.cmd --yes skills@1.11.0 add qibingshen/qbs-vercel-skills -s "java-*" -a codex -g -y --no-telemetry
```

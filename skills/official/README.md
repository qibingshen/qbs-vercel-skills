# 官方 Skills 选用指南

在仓库根目录运行 `npm.cmd run skills:<分组>` 全局安装，或运行 `npm.cmd run skills:local -- <分组>` 仅安装到当前项目。例如，`npm.cmd run skills:local -- database` 安装 Redis 的四个 Skill。各分组共用[依赖清单](package.json)和[版本锁](skills-lock.json)。

下表按 [personal](../personal/) 的 22 个子目录列出适用任务。官方指该 Skill 由表中所列组织发布。未核实到适合日常业务开发的原厂专项时，表中列出可用的通用能力或官方文档。文档链接不参与安装。

| 分组和子目录 | 推荐与适用范围 |
| --- | --- |
| `common/code-review` | 用 [Anthropic](https://github.com/anthropics/knowledge-work-plugins/tree/main/engineering/skills) 的 `code-review` 审查本地差异，再用 `testing-strategy` 补充边界条件和回归用例。 |
| `common/git` | [GitHub CLI](https://github.com/cli/cli/tree/trunk/skills/gh) 的 `gh` 用于 GitHub PR、Issue 和工作树。调用时需要本机的 `gh` 命令。纯 Git 操作参阅 [Git 手册](https://git-scm.com/docs)。 |
| `database/mysql` | 暂缺 MySQL 原厂专项。查询计划、索引和优化策略参阅 [MySQL 优化手册](https://dev.mysql.com/doc/refman/8.4/en/optimization.html)。 |
| `database/redis` | [Redis](https://github.com/redis/agent-skills/tree/main/skills) 的 `redis-core` 负责键名、缓存结构和数据类型选择，`redis-connections` 用于连接池、管道和慢命令分析。`redis-clustering` 用于分片和副本读取，`redis-search` 用于索引、全文及向量检索。 |
| `devops/docker` | [Docker](https://github.com/docker/skills) 的 `docker-project-foundations` 用于项目容器化初始化，`docker-build-strategies` 用于多阶段构建和缓存，`docker-compose-patterns` 用于服务编排与本地调试。 |
| `devops/nginx` | 暂缺 NGINX 原厂专项。反向代理、配置指令和模块参阅 [NGINX 文档](https://nginx.org/en/docs/)。 |
| `frontend/nextjs` | 独立的 `nextjs` 组来自 [Next.js 官方仓库](https://github.com/vercel/next.js/tree/629bd4abd26619f757f25292b07ea78e60e2298b/skills)。`next-dev-loop` 用于运行验证，`next-performance` 定位性能瓶颈，`next-bundle-optimizer` 分析客户端包体积。 |
| `frontend/react` | 前端组只安装 [React 官方文档仓库的 react-expert](https://github.com/reactjs/react.dev/blob/main/.claude/skills/react-expert/SKILL.md)。它从 React 源码、测试和讨论中核实 API 行为，适合研究和文档写作。实际研究可能需要拉取 React 源码、调用 GitHub CLI 和并行研究工具。安装时只部署 Skill 文件。 |
| `frontend/vue` | 前端组未收录 Vue 专项。框架用法参阅 [Vue 官方指南](https://vuejs.org/guide/introduction.html)。 |
| `java/springboot` | Java 组暂时留空。通用审查和测试规划可另选 `common` 组。Spring Boot 专项参阅 [官方参考](https://docs.spring.io/spring-boot/reference/index.html)及[原厂 Skill 提议](https://github.com/spring-projects/spring-boot/issues/50893)。 |
| `java/mybatis-plus` | 用通用审查检查分页、空条件和批量操作。Mapper 写法参阅 [MyBatis-Plus](https://baomidou.com/)。原厂的 [mybatis-upstream-maintenance](https://github.com/baomidou/mybatis-plus/blob/3.0/.agents/skills/mybatis-upstream-maintenance/SKILL.md) 专供框架源码维护，未收录。 |
| `java/maven` | 用通用审查检查 POM 依赖变更。暂缺 Apache Maven 原厂专项，生命周期和插件配置参阅 [Maven 指南](https://maven.apache.org/guides/index.html)。 |
| `nodejs/express` | 暂缺 Express 原厂专项。路由参阅 [Express 指南](https://expressjs.com/en/guide/routing/)，通用接口审查可选 `common` 组。 |
| `nodejs/nestjs` | [NestJS](https://github.com/nestjs/agent-skills) 的 `nestjs`、`nestjs-feature`、`nestjs-auth`、`nestjs-data`、`nestjs-testing` 覆盖框架基础、功能模块、认证、数据访问和测试。`nestjs-production` 仍仅供[单独选用](optional.json)。 |
| `python/django` | 暂缺 Django 原厂专项。模型、迁移和视图参阅 [Django 文档](https://docs.djangoproject.com/en/stable/)，通用测试规划可选 `common` 组。 |
| `python/fastapi` | [FastAPI](https://github.com/fastapi/fastapi/tree/master/fastapi/.agents/skills/fastapi) 的 `fastapi` 用于路由、请求模型、依赖注入和测试。 |
| `ui/design-system` | [Anthropic](https://github.com/anthropics/knowledge-work-plugins/tree/main/design/skills/design-system) 的 `design-system` 用于梳理设计令牌、组件变体和状态规范。 |
| `ui/figma` | [Figma 官方组](https://github.com/figma/mcp-server-guide/tree/68e6bc05f47ab860cb320d422a264e9a119f7c81/skills) 的 `figma-use` 提供画布操作基础，`figma-generate-design` 将界面转到设计稿，`figma-design-to-code` 辅助还原设计稿。 |
| `ui/prototype` | 在已授权的 Figma 环境中组合 `figma-use` 和 [figma-add-prototyping](https://github.com/figma/mcp-server-guide/tree/main/skills/figma-add-prototyping)，设置点击跳转、浮层和组件状态。用 [video-interaction-mapper](https://github.com/figma/mcp-server-guide/tree/main/workflow-skills/video-interaction-mapper) 从录屏中提取关键帧和交互状态。 |
| `ui/ux-design` | 用 [Anthropic](https://github.com/anthropics/knowledge-work-plugins/tree/main/design/skills) 的 `user-research` 规划访谈和可用性测试，用 `design-critique` 检查任务流程和信息层级。 |
| `ui/visual-design` | 用 [Anthropic](https://github.com/anthropics/skills/tree/main/skills/frontend-design) 的 `frontend-design` 将布局、字体和配色实现为页面与组件。 |
| `ui/wireframe` | 用 `figma-use-figjam` 编辑白板，`figma-generate-diagram` 梳理流程图，`figma-spec` 记录交互规格，再用 `design-critique` 评审线框的导航和布局。 |

## Next.js 运行条件

选择 `next-performance` 时会同时选中同一版本的 `next-bundle-optimizer`。按[开发验证说明](https://github.com/vercel/next.js/blob/629bd4abd26619f757f25292b07ea78e60e2298b/skills/next-dev-loop/SKILL.md)，`next-dev-loop` 需要 Next.js 16.3+、Turbopack、开发服务器和 agent-browser。安装仅写入 Skill 文件。开启请求记录、调整 MCP 配置或发送数据前需单独获得授权。

## Anthropic 的配套说明

`code-review` 引用[工程连接器说明](https://github.com/anthropics/knowledge-work-plugins/blob/ac1fedc80c3113d3e2dee55b7c5a17ff887d0c25/engineering/CONNECTORS.md)，`design-critique` 和 `design-system` 引用[设计连接器说明](https://github.com/anthropics/knowledge-work-plugins/blob/ac1fedc80c3113d3e2dee55b7c5a17ff887d0c25/design/CONNECTORS.md)。两份文件同名，内容不同。[资源清单](resources.json) 分别锁定来源、提交、路径和 SHA-256。

使用本仓库根目录的 npm 安装命令，每个相关 Skill 会在自己的目录中获得一份对应的 `CONNECTORS.md`。`SKILL.md` 的链接随之改为同目录引用。校验时单独检查配套文件，再按上游原始链接计算 Skill 内容哈希。直接运行 Vercel Skills CLI 不会自动补齐这些配套文件。升级上述 Skill 时，请同步核对资源清单中的提交和哈希。

## Figma 配套资料

UI 组将 13 个 Figma Skill 锁定在同一提交，保留相互引用的说明和示例。生成页面和添加原型交互时需要先读取 [figma-use](https://github.com/figma/mcp-server-guide/blob/68e6bc05f47ab860cb320d422a264e9a119f7c81/skills/figma-use/SKILL.md)。

- 组件库和设计令牌使用 `figma-generate-library`，组件与代码的映射使用 `figma-code-connect`。两者均由 [figma-generate-design](https://github.com/figma/mcp-server-guide/blob/68e6bc05f47ab860cb320d422a264e9a119f7c81/skills/figma-generate-design/SKILL.md) 引用。
- 3D 姿态使用 `figma-3d-transforms`，时间轴动画和[缓动曲线](https://github.com/figma/mcp-server-guide/blob/68e6bc05f47ab860cb320d422a264e9a119f7c81/skills/figma-use/references/variable-patterns.md#L70)使用 `figma-use-motion`，演示文稿使用 `figma-use-slides`。
- `figma-generate-diagram` 依赖 `figma-use` 和 `figma-use-figjam`。[新建文件说明](https://github.com/figma/mcp-server-guide/blob/68e6bc05f47ab860cb320d422a264e9a119f7c81/skills/figma-create-new-file/SKILL.md) 单独锁定为配套文档 `figma-create-new-file.md`，放在流程图工具目录中，仅供查阅。校验时还原上游链接并检查文档哈希。
- `video-interaction-mapper` 的上游路径是 `workflow-skills/video-interaction-mapper`。实际处理录屏需要 FFmpeg、ffprobe 和带 Pillow 的 Python 环境。上传关键帧或写入 Figma 文件前先确认用户授权。

实际访问 GitHub、操作 Figma 文件或调整鉴权时遵循[统一安全规则](../../AGENTS.md)。安装命令只管理 Skill 文件，不会安装 GitHub CLI、配置 Figma MCP 或绑定账号。

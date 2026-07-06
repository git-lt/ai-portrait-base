# AGENTS.md

> 本文件面向 AI 编程助手（Agent / Copilot / Cursor 等），用于快速理解本项目结构、约定与工作方式。修改代码前请先通读本文。

## 1. 项目概述

**底片工坊（PortraitBase）** 是一款基于 **Electron + Vue 3 + Vite** 的桌面端 AI 人像工作台。

- 产品代号：`PortraitBase`（`package.json` 中为 `portraitbase-desktop`）
- 当前版本：`0.1.0`（MVP 阶段）
- 核心定位：用户上传一张照片，先生成一张真实保留型的**证件照底片**，再作为后续人像延展（创意照等）的基础素材。
- 详细产品定义见 `docs/product-development.md`，视觉与设计规范见根目录 `design.md`，页面布局见 `docs/app-page-layouts.md`。

## 2. 技术栈

| 层 | 技术 |
|---|---|
| 桌面框架 | Electron 35 |
| 构建 | electron-vite 3 + Vite 6 |
| 主进程 / Preload | TypeScript（ES2022, NodeNext, strict） |
| 渲染进程 | Vue 3.5 + Vue Router 4（hash 模式）+ Pinia 2 |
| UI 组件库 | @nuxt/ui 4（`@nuxt/ui/vite` 插件）+ TDesign Icons |
| 样式 | Tailwind CSS 4 + 自定义 CSS |
| 本地存储 | better-sqlite3（SQLite，WAL 模式） |
| 工具 | @vueuse/core |

> 注意：项目未使用 ESLint / Prettier / 测试框架。代码风格以现有文件为准。类型检查通过 `npm run typecheck`。

## 3. 目录结构

```
ai-portrait-base/
├── docs/                     # 产品、设计、页面布局文档（先读这里再动手）
├── src/
│   ├── main/                 # Electron 主进程
│   │   ├── index.ts          # 应用入口：建窗、初始化服务、注册 IPC
│   │   ├── ipc.ts            # 所有 ipcMain.handle 处理器集中在此
│   │   ├── paths.ts          # 用户目录 ~/.portraitbase 下的路径定义
│   │   ├── types.d.ts
│   │   └── services/
│   │       ├── database.ts   # better-sqlite3 封装 + 建表 bootstrap
│   │       ├── files.ts      # 文件落盘（uploads/outputs/templates）
│   │       ├── tasks.ts      # 任务创建与异步执行编排
│   │       ├── ai.ts         # AI 生成调用（OpenAI 兼容协议：图生图 / 文生图 / 视觉检测）
│   │       ├── stats.ts      # 仪表盘统计聚合
│   │       └── logger.ts     # 日志服务
│   ├── preload/
│   │   └── index.ts          # contextBridge 暴露 window.portraitbase API
│   └── renderer/
│       ├── index.html
│       └── src/
│           ├── main.ts       # Vue 应用装配（Pinia + Router + Nuxt UI）
│           ├── App.vue
│           ├── router.ts     # 五个主页面路由
│           ├── layouts/WorkspaceLayout.vue   # 侧边栏 + 顶栏外壳
│           ├── pages/        # GeneratePage / TemplatePage / ConfigPage / HistoryPage / SettingsPage
│           ├── components/
│           ├── styles/main.css
│           └── types/window.d.ts            # window.portraitbase 类型声明
├── dist/                     # 构建产物（main / preload / renderer）
├── data/  resources/         # 预留资源目录（当前为空）
├── electron.vite.config.ts   # main / preload / renderer 三段配置
├── tsconfig.json             # 路径别名 @main/* @preload/* @renderer/*
└── package.json
```

### 路径别名（tsconfig.json）
- `@main/*` → `src/main/*`
- `@preload/*` → `src/preload/*`
- `@renderer/*` → `src/renderer/src/*`

> 注意：源码中 import 实际多使用 `.js` 后缀（NodeNext 要求），如 `from './ipc.js'`，请保持一致。

## 4. 架构与数据流

```
渲染进程 (Vue)  ──window.portraitbase.*──▶  preload (contextBridge)  ──ipcRenderer.invoke──▶  主进程
                                                                                                  │
                                                       ipcMain.handle ('app:*')  ◀──────────────┘
                                                                                                  │
                                                          Services (db / files / tasks / ai)
                                                                                                  │
                                                          SQLite (~/.portraitbase/portraitbase.sqlite)
                                                          文件系统 (uploads / outputs / templates)
```

### 4.1 进程职责
- **主进程**：持有所有服务实例（`DatabaseService` / `FileService` / `AiService` / `TaskService`），处理 IPC、文件 IO、数据库读写、AI 调用。在 `src/main/index.ts` 中按 `db → files → ai → tasks` 顺序构造并注入。
- **Preload**：仅做桥接，把 `ipcRenderer.invoke` 包装为 `window.portraitbase.*` 方法，不包含业务逻辑。
- **渲染进程**：纯 UI，通过 `window.portraitbase` 与主进程通信，**不直接访问 Node / 文件系统**（`contextIsolation: true`, `nodeIntegration: false`）。

### 4.2 IPC 通道（`app:*` 命名空间）
集中在 `src/main/ipc.ts`，新增 IPC 请在此文件追加：
- `app:get-paths` / `app:list-config`
- `app:save-provider` / `app:save-template`
- `app:import-image` / `app:upload-image`
- `app:create-task` / `app:list-tasks`
- `app:list-assets` / `app:delete-asset` / `app:delete-upload`
- `app:delete-template`
- `app:open-dialog`

> 实际通道以 `src/main/ipc.ts` 中 `ipcMain.handle(...)` 注册为准；此处列表可能滞后。

> 新增前端可调用能力时，必须三处同步：`src/main/ipc.ts`（handler）+ `src/preload/index.ts`（桥接）+ `src/renderer/src/types/window.d.ts`（类型）。

### 4.3 数据库表（`src/main/services/database.ts`）
`settings`、`providers`、`models`、`templates`、`tasks`、`assets`、`history`、`model_configs`。
- 应用启动时自动 `CREATE TABLE IF NOT EXISTS`（bootstrap）。
- 复杂字段（如 `params`、`sampleImages`）以 JSON 字符串存入，读取后需 `JSON.parse`。
- 时间戳统一使用 ISO 字符串（`new Date().toISOString()`）。

### 4.4 任务执行模型
- `TaskService.createTask`：先以 `pending` 落库，再用 `queueMicrotask` 异步推进 `pending → running → succeeded | failed`。
- `AiService.generate` **已对接真实 AI**（OpenAI 兼容协议）：以 `inputPath` 为参考图走 multipart `/images/edits`（图生图），返回真实图片字节；预处理任务（`category=prefetch`）走独立增强提示词。模型配置从 `model_configs` 表读取（按 `category=image-generation` 的默认模型）。改造时注意保持 `tasks.ts` 中的状态机与产物落盘逻辑稳定。

### 4.5 运行时目录（`~/.portraitbase/`）
```
~/.portraitbase/
├── portraitbase.sqlite        # 数据库
├── config/
└── data/
    ├── uploads/               # 用户导入图
    ├── outputs/               # 生成结果
    └── templates/             # 模板素材
```

## 5. 渲染进程页面

路由（hash 模式，定义于 `src/renderer/src/router.ts`）：

| 路径 | 页面 | 说明 |
|---|---|---|
| `/generate` | GeneratePage | 证件照生成（上传 → 参数 → 生成） |
| `/templates` | TemplatePage | 模板管理 |
| `/workshop` | ConfigPage | 创意工坊 |
| `/history` | HistoryPage | 生成历史 |
| `/dashboard` | DashboardPage | 使用统计（KPI / 趋势 / 类目 / 模型） |
| `/settings` | SettingsPage | 设置（模型配置 / 目录 / 日志） |

- 外壳由 `WorkspaceLayout.vue` 提供：`USidebar`（深紫 `#10051B`）+ 顶栏 + `<router-view />`，背景 `#050010`。
- 主题切换通过 `@vueuse/core` 的 `useColorMode`。
- 部分页面使用 `PagePlaceholder.vue` 占位，逐步替换为真实实现。

### Design Token 系统（已对齐）

设计 token 以根目录 `design.md` 为**唯一权威来源**（从内部 Figma 设计文件同步），落地为 `src/renderer/src/styles/main.css` 中的 CSS variables（`--color-*` / `--font-*` / `--space-*` / `--radius-*` 等）。**所有页面/组件的颜色、字号、间距、圆角必须引用这些变量，禁止再硬编码色值或像素**。

- 颜色：深色紫调，强调色 `--color-accent-primary: #9333EA`，背景 `--color-bg-page: #050010`。
- 字体：`Inter`，base 13px（高密度工作台）。
- Light 模式在 Figma 中尚未设计（变量全为白），当前仅 Dark 主题。
- `main.css` 同时保留了旧别名变量（`--bg-base` / `--accent` 等）指向新 token，向后兼容。

## 6. 常用命令

```bash
npm run dev        # 启动 electron-vite 开发（主+预加载+渲染热更新）
npm run build      # 构建到 dist/
npm run preview    # 预览构建产物
npm run typecheck  # tsc --noEmit 类型检查（提交前建议跑）
```

无测试、无 lint 命令。

## 7. 编码约定

- **TypeScript strict 模式**，禁止 `any` 滥用；`src/main/services/database.ts` 中的 `db: any` 是 better-sqlite3 类型缺失的已知妥协，新增代码尽量避免。
- **模块导入**：主进程/preload 使用 NodeNext 风格，import 路径带 `.js` 后缀（即使源是 `.ts`）。渲染进程遵循 Vue/Vite 习惯。
- **IPC 数据校验**：当前 handler 对入参校验较弱，新增涉及文件删除/写入的通道时，务必校验路径在 `~/.portraitbase` 范围内，防止越权。
- **文件命名**：服务类用 PascalCase（`DatabaseService`），页面组件用 PascalCase `.vue`，其余工具小写。
- **文案语言**：面向用户的中文，代码注释可中可英，保持与周边代码一致。
- **新增页面**：在 `router.ts` 注册路由、在 `pages/` 增组件、必要时在 `WorkspaceLayout.vue` 的 `navigationItems` 加入侧边栏入口。
- **Design Token**：颜色 / 字号 / 间距 / 圆角统一引用 `main.css` 中的 CSS variables（`--color-*` 等，源自 Figma，规范见 `design.md`），**不要硬编码色值或像素**。新增 token 先在 Figma + `design.md` 定义，再同步到 `main.css`。

## 8. 当前已知 TODO / 改造点

1. ~~`AiService.generate` 为桩实现~~ **已完成**：对接 OpenAI 兼容协议（图生图 / 文生图 / 视觉检测）。后续可扩展 adapter 层接入非兼容 Provider。
2. ~~`ConfigPage.vue`（创意工坊）为占位页~~ **已实现**：创意工坊 / 模板管理 / 模型配置 / 使用统计 / 日志 均已落地。
3. 设计 token 已对齐 Figma（见根目录 `design.md`），但 Figma 中 Light 模式、语义色、阴影、动效尚未定义，待补全。
4. 任务状态依赖前端轮询（产品文档要求），渲染层已有轮询逻辑，可考虑改为长连接推送以降低延迟。
5. 缺少自动化测试、CI 与打包（electron-builder 等）配置。
6. 模型层分层路由（基础层 / 高质量层 / 兜底层 fallback）尚未在生成链路中真正生效，当前仅按 `category` 取默认模型。

## 9. Agent 工作守则

- 修改 IPC / 数据库 schema / 服务签名等跨层内容时，**同步更新所有相关文件**（main / preload / renderer 类型），避免运行时断裂。
- 涉及用户数据（uploads/outputs/templates 表与文件）的删除操作，先确认目标存在再执行，并在响应中如实反馈结果。
- 优先保持既有架构（服务注入式、IPC 集中注册），不要引入未列在技术栈的新框架，除非明确要求。
- 产出代码前，先对照 `docs/` 下的产品与设计文档，确保不偏离 MVP 范围与视觉意图。
```

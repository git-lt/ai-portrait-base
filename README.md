<div align="center">

# 证影工坊 · PortraitBase

**桌面端 AI 人像工作台 —— 上传一张照片，生成一张可复用的证件照底片**

[![Electron](https://img.shields.io/badge/Electron-35-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Vue](https://img.shields.io/badge/Vue-3.5-42B883?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Status](https://img.shields.io/badge/status-MVP%200.1.0%20%E5%B7%B2%E5%AF%B9%E6%8E%A5%20AI-brightgreen)](#)

<img src="./resources/app-logo.png" alt="PortraitBase" width="160" />

</div>

---

> [English](#english) · **简体中文**（下方）

证影工坊（PortraitBase）是一款基于 **Electron + Vue 3** 的桌面端 AI 人像工作台。用户上传一张照片后，系统先生成一张**真实保留型证件照底片**，再作为后续人像延展（创意照等）的基础素材。

第一版聚焦「生成一张合格的证件照底片」：不做复杂图片编辑器，不做手动抠图、美颜、补光，而是通过 AI 提示词控制背景与尺寸，保持人物身份一致。

> ✅ 本项目已完成 **MVP v0.1.0**，已对接真实 AI Provider（OpenAI 兼容协议），主流程可用。

## ✨ 核心特性

- 🖼️ **一键生成证件照底片** —— 上传 → 参数选择 → AI 生成 → 下载，全流程本地完成。
- 🤖 **已对接真实 AI** —— 通过 OpenAI 兼容协议（`/images/edits` 图生图、`/images/generations` 文生图、`/chat/completions` 视觉检测），支持分辨率档位（1k/2k/4k）、宽高比、多图参考。
- 🎨 **参数化生成** —— 尺寸预设、背景色、清晰度档位、分辨率、宽高比等参数。
- 📑 **模板管理** —— 内置证件照 / 创意照模板，支持自定义模板、类目分组、封面图。
- 🧩 **多模型配置中心** —— 多模型 / 多 `baseUrl` / 多 `apiKey` 配置，按类目（图片生成 / 图片识别）设默认模型，内置连通性测试。
- 📊 **使用统计** —— KPI 卡片、近 30 天趋势、类目占比、模型排行、缓存占用（基于 [VChart](https://visactor.io/vchart)）。
- 💾 **本地优先** —— SQLite（WAL 模式）存储元数据，原图与生成结果全部落盘在用户目录，**不依赖云端存储**。
- 📜 **本地任务队列** —— `pending → running → succeeded | failed` 状态机，前端轮询。
- 📝 **本地日志** —— 主进程日志落盘 + 前端查看面板，便于排查。
- 🎯 **高密度工作台 UI** —— 对齐设计 Token，深紫主题，Inter 字体，base 13px。
- 🔒 **安全沙箱** —— `contextIsolation: true` + `nodeIntegration: false`，渲染进程不直接访问文件系统。

## 🛠️ 技术栈

| 层 | 技术 |
|---|---|
| 桌面框架 | [Electron 35](https://www.electronjs.org/) |
| 构建 | [electron-vite 3](https://electron-vite.org/) + [Vite 6](https://vitejs.dev/) |
| 主进程 / Preload | TypeScript（ES2022, NodeNext, strict） |
| 渲染进程 | [Vue 3.5](https://vuejs.org/) + [Vue Router 4](https://router.vuejs.org/)（hash 模式）+ [Pinia 2](https://pinia.vuejs.org/) |
| UI 组件库 | [@nuxt/ui 4](https://ui.nuxt.com/) + [TDesign Icons](https://github.com/Tencent/tdesign-icons) |
| 样式 | [Tailwind CSS 4](https://tailwindcss.com/) + 自定义 CSS |
| 本地存储 | [better-sqlite3](https://github.com/WiseLibs/better-sqlite3)（SQLite，WAL 模式） |
| 图表 | [@visactor/vchart](https://visactor.io/vchart)（使用统计面板） |
| 工具 | [@vueuse/core](https://vueuse.org/) |

## 📦 环境要求

- **Node.js ≥ 18**（推荐 20+，已在 Node 22 下验证）
- **npm ≥ 9**
- 操作系统：macOS / Windows / Linux
- Python 与 C++ 编译工具链（用于编译 `better-sqlite3` 原生模块）
  - macOS：Xcode Command Line Tools（`xcode-select --install`）
  - Windows：`npm install --global windows-build-tools` 或 Visual Studio Build Tools
  - Linux：`build-essential` / `python3`

## 🚀 快速开始

```bash
# 1. 克隆仓库
git clone git@github.com:git-lt/ai-portrait-base.git
cd ai-portrait-base

# 2. 安装依赖
npm install

# 3. 启动开发环境（主进程 + preload + 渲染进程热更新）
npm run dev

# 4. 构建生产产物到 dist/
npm run build

# 5. 预览构建产物
npm run preview

# 6. 类型检查（提交前建议执行）
npm run typecheck
```

应用启动后，运行时数据保存在：

```
~/.portraitbase/
├── portraitbase.sqlite        # 数据库
├── config/                    # 配置
└── data/
    ├── uploads/               # 用户导入图
    ├── outputs/               # 生成结果
    └── templates/             # 模板素材
```

## 📂 项目结构

```
ai-portrait-base/
├── docs/                          # 产品、设计、页面布局文档（先读这里再动手）
│   ├── product-development.md     # 产品开发文档
│   ├── app-page-layouts.md        # 页面布局
│   └── features.md                # 功能清单
├── src/
│   ├── main/                      # Electron 主进程
│   │   ├── index.ts               # 应用入口：建窗、初始化服务、注册 IPC
│   │   ├── ipc.ts                 # 所有 ipcMain.handle 处理器集中在此
│   │   ├── paths.ts               # 用户目录 ~/.portraitbase 下的路径定义
│   │   └── services/
│   │       ├── database.ts        # better-sqlite3 封装 + 建表 bootstrap
│   │       ├── files.ts           # 文件落盘（uploads/outputs/templates）
│   │       ├── tasks.ts           # 任务创建与异步执行编排
│   │       ├── ai.ts              # AI 生成调用（OpenAI 兼容协议：图生图/文生图/视觉检测）
│   │       ├── stats.ts           # 仪表盘统计聚合（KPI/趋势/类目/模型）
│   │       └── logger.ts          # 日志服务
│   ├── preload/
│   │   └── index.ts               # contextBridge 暴露 window.portraitbase API
│   └── renderer/
│       └── src/
│           ├── main.ts            # Vue 应用装配（Pinia + Router + Nuxt UI）
│           ├── App.vue
│           ├── router.ts          # 六个主页面路由
│           ├── layouts/WorkspaceLayout.vue   # 侧边栏 + 顶栏外壳
│           ├── pages/             # Generate / Template / Workshop / History / Dashboard / Settings
│           ├── components/        # 复用组件
│           ├── styles/main.css    # 设计 Token（CSS variables）
│           └── types/window.d.ts  # window.portraitbase 类型声明
├── resources/                     # 应用图标、Logo
├── design.md                      # 视觉与设计规范（源自 Figma，唯一权威）
├── AGENTS.md                      # 面向 AI 编程助手的项目导览
├── electron.vite.config.ts        # main / preload / renderer 三段配置
├── tsconfig.json                  # 路径别名 @main/* @preload/* @renderer/*
└── package.json
```

## 🏗️ 架构与数据流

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

- **主进程**：持有所有服务实例，处理 IPC、文件 IO、数据库读写、AI 调用。
- **Preload**：仅做桥接，把 `ipcRenderer.invoke` 包装为 `window.portraitbase.*`，不包含业务逻辑。
- **渲染进程**：纯 UI，通过 `window.portraitbase` 与主进程通信，不直接访问 Node / 文件系统。

数据库表：`settings`、`providers`、`models`、`templates`、`tasks`、`assets`、`history`、`model_configs`（应用启动时自动 `CREATE TABLE IF NOT EXISTS`）。

> 📖 更详细的架构、数据模型、IPC 通道与编码约定，请阅读 [AGENTS.md](./AGENTS.md)。

## 🗺️ 路线图

- [x] V0.1 产品原型 —— 页面原型、用户主流程、Provider 接口抽象
- [x] V0.2 MVP 开发 —— 对接真实 AI Provider（OpenAI 兼容协议），打通上传 → 生成 → 下载；模板管理、模型配置、使用统计、本地日志
- [ ] V0.3 风格扩展 —— 更多背景模板、尺寸模板
- [ ] V0.4 后续扩展 —— 其它人像派生能力、长期作品库

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！在动手前请先阅读 [AGENTS.md](./AGENTS.md)，了解项目架构与编码约定。

开发约定摘要：

- TypeScript strict 模式，避免 `any`。
- 主进程 / preload 使用 NodeNext 风格，import 路径带 `.js` 后缀（即使源是 `.ts`）。
- 颜色 / 字号 / 间距 / 圆角统一引用 `main.css` 中的 CSS variables（源自 Figma），**不要硬编码色值或像素**。
- 新增 IPC 能力时，必须三处同步：`src/main/ipc.ts`（handler）+ `src/preload/index.ts`（桥接）+ `src/renderer/src/types/window.d.ts`（类型）。
- 提交前运行 `npm run typecheck`。

## 📄 许可证

本项目基于 [MIT License](./LICENSE) 开源。

Copyright © 2026 [git-lt](https://github.com/git-lt)

---

<a name="english"></a>

# PortraitBase (English)

**PortraitBase** is a desktop AI portrait workstation built with **Electron + Vue 3**. Upload a single photo, and the app first generates a **faithfulness-preserving ID-photo base image**, which then serves as the foundation for downstream portrait extensions (creative shots, etc.).

The first release focuses on **producing a qualified ID-photo base** — no complex image editor, no manual cutout / retouch / relighting. Instead, background and dimensions are controlled via AI prompts while preserving the subject's identity.

> ✅ **MVP v0.1.0 is complete** — connected to a real AI provider (OpenAI-compatible protocol); the main flow is usable.

## Features

- 🖼️ One-shot ID-photo base generation — upload → params → AI → download, all local.
- 🤖 Real AI integration — OpenAI-compatible protocol (`/images/edits` img2img, `/images/generations` text2img, `/chat/completions` vision check), with resolution tiers (1k/2k/4k), aspect ratios, multi-image reference.
- 🎨 Parametric generation — size presets, background color, quality tier, resolution, aspect ratio.
- 📑 Template management — built-in ID-photo / creative templates, custom templates, category grouping, cover images.
- 🧩 Multi-model config center — multiple models / base URLs / API keys; default model per category (image-generation / image-recognition); built-in connectivity test.
- 📊 Usage dashboard — KPI cards, 30-day trend, category share, model ranking, cache size (via [VChart](https://visactor.io/vchart)).
- 💾 Local-first — SQLite (WAL) for metadata; originals and outputs live on disk under the user directory.
- 📜 Local task queue — `pending → running → succeeded | failed`, polled by the renderer.
- 📝 Local logging — main-process logs persisted to disk with an in-app viewer.
- 🎯 High-density workstation UI — design-token-driven, dark purple theme, Inter @ 13px.
- 🔒 Secure sandbox — `contextIsolation: true`, `nodeIntegration: false`.

## Quick Start

```bash
git clone git@github.com:git-lt/ai-portrait-base.git
cd ai-portrait-base
npm install
npm run dev        # start dev (hot-reload across main/preload/renderer)
npm run build      # build to dist/
npm run typecheck  # type-check
```

## Tech Stack

Electron 35 · electron-vite 3 + Vite 6 · Vue 3.5 + Vue Router 4 + Pinia 2 · @nuxt/ui 4 · Tailwind CSS 4 · better-sqlite3 · TypeScript 5.8 (strict)

## License

[MIT](./LICENSE) © 2026 [git-lt](https://github.com/git-lt)

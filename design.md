# Design System: 底片工坊（PortraitBase）

> **Source of truth**：本文档中的所有 design token 均从 Figma 文件（`fetch_variables` 拉取）同步而来，是唯一权威来源。代码实现（`WorkspaceLayout.vue` 等）若与本文冲突，**以本文为准**。
>
> Figma 设计文件（内部源） · 页面「AI证件照 - 模板管理」。

---

## 0. Token 速查（Dark 模式 · 当前唯一实现）

| Token | 值 | 用途 |
|---|---|---|
| `bg-page` | `#050010` | 页面最底层 |
| `bg-sidebar` | `#10051B` | 侧边栏 |
| `bg-panel` | `rgba(255,255,255,0.025)` | 面板底 |
| `bg-card` | `rgba(255,255,255,0.04)` | 卡片底 |
| `bg-input` | `rgba(255,255,255,0.05)` | 输入框底 |
| `accent-primary` | `#9333EA` | 主强调（选中 / 主按钮 / 高亮） |
| `accent-light` | `#A855F7` | 强调浅（悬浮态文字 / 次强调） |
| `text-primary` | `rgba(255,255,255,1)` | 主文本 |
| `text-secondary` | `rgba(255,255,255,0.55)` | 次文本 |
| `border-default` | `rgba(255,255,255,0.08)` | 默认分割线 / 边框 |

---

## 1. 视觉气质

整体气质偏安静、清爽、实用，是「轻奢感的桌面照片工作台」而非传统后台。

- 大面积深色底（近黑紫），强调色用紫色而非暖橙，克制不刺眼。
- 信息分层依靠**白色透明度阶梯**（2.5% / 4% / 5% / 8%），而非硬切线。
- 强调色 `#9333EA` 仅用于选中态、主按钮、激活标签——一屏内出现频次极低。
- 圆角柔和（8–12px），阴影浅，边界靠半透明描边而非实线。
- 布局是三栏工作台，信息密度中等偏高但不拥挤。
- 交互像「参数化生成器」，而不是「相册浏览器」。

> ⚠️ **历史差异说明**：早期 `docs/design.md`（浅暖白 / 珊瑚橙）已被废弃。当前实际设计与 Figma 一致为**深色紫调**主题。Light 模式在 Figma 中尚未设计（变量全为白），暂不实现。

---

## 2. Color Tokens

### 2.1 背景层（Background）

| Token | Dark 值 | 用途 |
|---|---|---|
| `bg-page` | `#050010` | 应用最外层底（`WorkspaceLayout .shell`） |
| `bg-sidebar` | `#10051B` | 侧边栏 `USidebar` 底色 |
| `bg-panel` | `rgba(255,255,255,0.025)` | 右侧面板 / 内容容器底 |
| `bg-card` | `rgba(255,255,255,0.04)` | 卡片 / 浮层底 |
| `bg-input` | `rgba(255,255,255,0.05)` | 输入框 / 选择器底 |

### 2.2 强调色（Accent）— 紫色系

| Token | Dark 值 | 用途 |
|---|---|---|
| `accent-primary` | `#9333EA` | 主按钮 / 选中态 / 链接 / 进度高亮 |
| `accent-light` | `#A855F7` | 选中态文字色 / 次强调 |
| `accent-bg` | `rgba(147,51,234,0.15)` | 选中项的底色（pill nav active） |
| `accent-bg-hover` | `rgba(147,51,234,0.20)` | 选中项 hover 底色 |
| `accent-border` | `rgba(147,51,234,0.40)` | 强调描边（聚焦输入框等） |

> 语义色（成功/警告/危险）Figma 尚未定义，沿用通用值：Success `#10B981`、Alert `#F59E0B`、Error `#EF4444`，待 Figma 补全后同步。

### 2.3 文本层（Text）— 白色透明度阶梯

| Token | Dark 值 | 用途 |
|---|---|---|
| `text-primary` | `rgba(255,255,255,1.00)` | 主标题 / 正文 |
| `text-secondary` | `rgba(255,255,255,0.55)` | 次级文本 / 说明 |
| `text-tertiary` | `rgba(255,255,255,0.45)` | 辅助信息 |
| `text-label` | `rgba(255,255,255,0.40)` | 表单 label |
| `text-placeholder` | `rgba(255,255,255,0.35)` | 输入框 placeholder |
| `text-hint` | `rgba(255,255,255,0.30)` | 提示文字 / 时间戳 |
| `text-disabled` | `rgba(255,255,255,0.25)` | 禁用态文字 |

### 2.4 边框层（Border）— 白色透明度阶梯

| Token | Dark 值 | 用途 |
|---|---|---|
| `border-subtle` | `rgba(255,255,255,0.06)` | 弱分隔 |
| `border-default` | `rgba(255,255,255,0.08)` | 默认分割线 / 卡片边 |
| `border-input` | `rgba(255,255,255,0.10)` | 输入框描边 |
| `border-accent` | `rgba(147,51,234,0.25)` | 强调描边 |

---

## 3. Typography Tokens

**字体族**：`Inter`（Figma 定义）。系统兜底 `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`。

| Token | 字号 | 行高 | 字重 |
|---|---|---|---|
| `size-2xl` | 20px | 28px | SemiBold（标题） |
| `size-lg` | 15px | 22px | Medium（区段标题） |
| `size-base` | 13px | 20px | Regular（正文） |
| `size-sm` | 12px | 18px | Regular（次级文本） |
| `size-xs` | 11px | 16px | Regular（辅助 / 标签） |

字重变量：`weight-semibold` / `weight-medium` / `weight-regular`。

> 注意：本设计字号偏小（base 13px），是为了在三栏高密度工作台里塞下更多参数。标题不要超过 20px，避免破坏「工具感」。

---

## 4. Spacing Tokens（4 的倍数节奏）

| Token | 值 | 用途 |
|---|---|---|
| `space-xs` | 4px | 紧凑间距（图标与文字） |
| `space-sm` | 8px | 组件内元素间距 |
| `space-md` | 12px | 卡片内边距 / 列表项间距 |
| `space-lg` | 20px | 区块间距 |
| `space-xl` | 28px | 大区块间距 / 面板内边距 |

---

## 5. Radius Tokens

| Token | 值 | 用途 |
|---|---|---|
| `radius-sm` | 8px | 按钮 / 标签 / 输入框 |
| `radius-md` | 10px | 小卡片 / 浮层 |
| `radius-lg` | 12px | 大卡片 / 面板 |
| `radius-full` | 24px | 胶囊按钮 / 头像 / pill 导航项 |

---

## 6. Layout Tokens

| Token | 值 | 说明 |
|---|---|---|
| `viewport-w` | 1440px | 设计基准视口宽（与主进程建窗 `width: 1440` 一致） |
| `viewport-h` | 900px | 设计基准视口高 |
| `sidebar-w` | 220px | 侧边栏宽（展开态） |
| `content-w` | 840px | 中间内容区宽 |
| `panel-w` | 380px | 右侧结果 / 参数面板宽 |
| `content-padding` | 24px | 内容区内边距 |
| `panel-padding` | 28px | 面板内边距 |

### 三栏布局（220 + 840 + 380 = 1440）

```
┌──────────┬────────────────────────────┬──────────────┐
│          │                            │              │
│ Sidebar  │      Content（参数/列表）    │   Panel      │
│  220px   │         840px              │   380px      │
│ #10051B  │   bg #050010 / 透明          │ rgba(255,    │
│          │                            │  255,255,.025)│
│ 导航      │   padding 24                │ padding 28   │
└──────────┴────────────────────────────┴──────────────┘
```

- **左侧 Sidebar**：深紫 `#10051B`，纵向，放主导航与工作区切换。
- **中间 Content**：放输入图、模板列表、参数控制。
- **右侧 Panel**：半透明底，放大图预览 / 结果对比。

> 顶栏（topbar）高 56px，背景 `rgba(11,6,19,0.96)`，分隔线 `rgba(255,255,255,0.06)`。

---

## 7. 组件规范

### 7.1 按钮
- **主按钮**：`accent-primary` `#9333EA` 实心，白字，`radius-sm`(8px)，高度偏大。
- **次按钮**：透明底 + `border-input` 描边，白字 `text-secondary`。
- **危险按钮**：红色文字或红色描边。
- **胶囊按钮**：`radius-full`(24px)，用于规格 / 背景色 / 风格等参数选择器，选中态用 `accent-bg` 底 + `accent-light` 文字。

### 7.2 卡片 / 容器
- 大圆角（`radius-lg` 12px），底色 `bg-card`，描边 `border-default`。
- 容器间用细描边 + 大留白分隔，不用硬切线。

### 7.3 输入 / 表单
- 高可点击面积 + 低视觉噪音。
- 底色 `bg-input`，描边 `border-input`，聚焦时描边切 `accent-border`。
- 占位文字 `text-placeholder`，label 用 `text-label`。

### 7.4 导航（pill 风格）
- `UNavigationMenu` pill 变体，`radius-full`。
- 选中态：底 `accent-bg`(紫 15%) + 文字 `accent-light`。
- 默认态：透明底，hover 时 `bg-card`。

### 7.5 图片预览
- 右侧面板核心承载，占面板最大面积。
- 预览边界简洁，不抢人像注意力。
- 支持 before/after 对比，用小标签区分。

---

## 8. CSS Variables 映射（建议落到 `styles/main.css`）

```css
:root {
  /* Color - Background */
  --color-bg-page: #050010;
  --color-bg-sidebar: #10051b;
  --color-bg-panel: rgba(255, 255, 255, 0.025);
  --color-bg-card: rgba(255, 255, 255, 0.04);
  --color-bg-input: rgba(255, 255, 255, 0.05);

  /* Color - Accent */
  --color-accent-primary: #9333ea;
  --color-accent-light: #a855f7;
  --color-accent-bg: rgba(147, 51, 234, 0.15);
  --color-accent-bg-hover: rgba(147, 51, 234, 0.20);
  --color-accent-border: rgba(147, 51, 234, 0.40);

  /* Color - Text */
  --color-text-primary: rgba(255, 255, 255, 1);
  --color-text-secondary: rgba(255, 255, 255, 0.55);
  --color-text-tertiary: rgba(255, 255, 255, 0.45);
  --color-text-label: rgba(255, 255, 255, 0.40);
  --color-text-placeholder: rgba(255, 255, 255, 0.35);
  --color-text-hint: rgba(255, 255, 255, 0.30);
  --color-text-disabled: rgba(255, 255, 255, 0.25);

  /* Color - Border */
  --color-border-subtle: rgba(255, 255, 255, 0.06);
  --color-border-default: rgba(255, 255, 255, 0.08);
  --color-border-input: rgba(255, 255, 255, 0.10);
  --color-border-accent: rgba(147, 51, 234, 0.25);

  /* Typography */
  --font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-size-2xl: 20px;
  --font-size-lg: 15px;
  --font-size-base: 13px;
  --font-size-sm: 12px;
  --font-size-xs: 11px;
  --line-height-2xl: 28px;
  --line-height-lg: 22px;
  --line-height-base: 20px;
  --line-height-sm: 18px;
  --line-height-xs: 16px;

  /* Spacing */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 12px;
  --space-lg: 20px;
  --space-xl: 28px;

  /* Radius */
  --radius-sm: 8px;
  --radius-md: 10px;
  --radius-lg: 12px;
  --radius-full: 24px;

  /* Layout */
  --sidebar-w: 220px;
  --content-w: 840px;
  --panel-w: 380px;
  --content-padding: 24px;
  --panel-padding: 28px;
  --topbar-h: 56px;
}
```

---

## 9. 与现有代码的对齐差异

`WorkspaceLayout.vue` 当前硬编码值与 Figma token 的对照（**建议统一为 Figma 值**）：

| 位置 | 现状（硬编码） | Figma token | 建议 |
|---|---|---|---|
| `.shell` / `.main` 背景 | `#0b0613` | `bg-page` `#050010` | 改用 `#050010` |
| `USidebar` inner bg | `#13081f` | `bg-sidebar` `#10051B` | 改用 `#10051B` |
| 导航选中底色 | `#9b3cff/10` | `accent-bg` `#9333EA/15%` | 改用 `#9333ea` + 15% |
| 导航选中文字 | `#d6b0ff` | `accent-light` `#A855F7` | 改用 `#a855f7` |
| 描边 `divide-white/4` 等 | tailwind 透明度类 | `border-subtle` 6% | 直接用 CSS 变量 |

---

## 10. 交互语气

状态反馈要直接、简短、可执行。成功时告诉用户下一步，失败时告诉用户该怎么改。不要用过度情绪化文案，也不要用太技术化的提示词。整套交互语言应该像一位冷静但可靠的工具助手。

文案以中文为主，短、直接、像工具软件，而不是宣传页。

---

## 11. 待补全

Figma 中尚未定义、后续需补充的 token：

- [ ] **Light 模式**：所有颜色变量在 Light mode 下全为白色，等于未设计。
- [ ] **语义色**：Success / Warning / Error / Info 的色值。
- [ ] **阴影 Elevation**：Figma 节点 `effects` 为空，多层阴影规范缺失。
- [ ] **动效 Motion**：时长 / 缓动曲线未定义。
- [ ] **字体字重数值**：当前只有名称（SemiBold/Medium/Regular），需对应到 600/500/400。
- [ ] **图标尺寸规范**：lucide 图标默认尺寸（推测 16/18/20，待确认）。

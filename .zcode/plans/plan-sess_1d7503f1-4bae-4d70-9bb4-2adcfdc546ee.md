实施计划：

1. 高清修复页表单增加旧照片专属选项
   - 修改 `src/renderer/src/pages/PhotoRestorationPage.vue`。
   - 保留顶部两个大模式：`旧照片修复` / `普通照片增强`。
   - 当模式为 `旧照片修复` 时，在按钮下方显示两个设置区：
     - `修复模式`：`黑白上色`、`去噪划痕`
     - `降噪等级`：`轻度`、`中度`、`深度`
   - 当模式为 `普通照片增强` 时，继续显示现有“轻度人像优化”，旧照片选项隐藏。

2. 前端状态与提交参数
   - 新增状态：
     - `repairMode: 'colorize' | 'scratch-denoise'`，默认 `colorize`，对应“黑白上色”。
     - `denoiseLevel: 'light' | 'medium' | 'deep'`，默认 `medium`。
   - `createTask` 提交时追加：
     - `repairMode`
     - `denoiseLevel`
   - 仅旧照片模式下这些参数有意义；普通照片增强模式仍保留 `lightPortraitEnhancement`。

3. 主进程提示词拼接
   - 修改 `src/main/ipc.ts` 中 `category === 'workshop-photo-restoration'` 分支。
   - 对传入的 `repairMode` 和 `denoiseLevel` 做白名单归一化，避免异常值进入提示词。
   - 旧照片修复提示词改为由以下部分组成：
     - 通用约束：严格保持人物、构图、服装、背景和原始内容，不要重绘成不同人物。
     - 修复模式提示：
       - 黑白上色：明确要求对黑白或褪色老照片进行自然可信的彩色化，还原肤色、服装和场景色彩。
       - 去噪划痕：重点去除噪点、污点、划痕、折痕和压缩伪影，不主动强制上色。
     - 降噪等级提示：
       - 轻度：轻度降噪，保留原始颗粒和年代质感。
       - 中度：中度降噪，平衡清晰度与自然纹理。
       - 深度：深度降噪和划痕修复，但避免蜡像感、过度磨皮和虚构细节。
   - 普通照片增强提示词保持当前逻辑不变。

4. 样式
   - 在 `PhotoRestorationPage.vue` scoped style 中增加旧照片选项样式。
   - 使用现有 design tokens（`--color-*`、`--space-*`、`--radius-*`），避免新增硬编码色值。
   - 风格上沿用当前页面卡片/分段按钮形式，让它和现有“轻度人像优化”卡片一致。

5. 验证
   - 修改完成后运行 `npm run typecheck`。
   - 若类型检查通过，反馈改动和两种修复模式对应提示词逻辑。
计划在 `src/renderer/src/pages/GeneratePage.vue` 内完成，不改 IPC / 数据库 / preload：

1. **复用“模型测试”里的预览方式**
   - 在 `GeneratePage.vue` 的 `<script setup>` 中引入 `v-viewer` 的 `api as viewerApi`。
   - 参考 `SettingsPage.vue` 中 `openImageViewer(src, cachedSize?)` 的实现，新增一个本页本地的 `openImageViewer(src: string)` 方法：点击后弹出单图预览，支持放大、拖拽、旋转等 viewer 能力。

2. **调整证件照生成结果卡片操作区**
   - 当前结果卡片已有右上角删除按钮和底部“设为底片”按钮。
   - 改成参考模型测试生成结果列表的悬浮操作样式：在缩略图右上角显示一组 hover 操作按钮：
     - “放大预览”（眼睛图标），调用 `openImageViewer(item.dataUrl)`。
     - “删除”（删除图标），继续调用现有 `deleteResult(item)`，保留当前确认弹窗与删除历史/文件/底片设置的逻辑。
   - 图片本身也可设置为可点击/键盘 Enter 预览，提升“预览效果”的可发现性与可访问性。
   - 保留左上角“底片”徽标与底部“设为底片 / 已设为底片”操作，避免影响现有底片工作流。

3. **更新对应样式**
   - 移除或替换原来的单个 `.result-delete-btn` 悬浮样式。
   - 新增类似 `SettingsPage.vue` 模型测试列表的右上角操作按钮组样式，例如 `.result-actions`、`.result-action-preview`、`.result-action-delete`。
   - 样式尽量使用现有设计 token（如 `--color-accent-primary`、`--color-error`、`--radius-sm` 等），并与当前证件照结果卡片尺寸、圆角、hover 过渡保持一致。

4. **验证**
   - 运行 `npm run typecheck`，确认新增 `v-viewer` 引入和 Vue 模板类型不报错。
   - 如类型检查失败，会按报错修复并反馈实际结果。
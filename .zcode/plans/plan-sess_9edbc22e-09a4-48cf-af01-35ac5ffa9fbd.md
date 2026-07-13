## 目标
调整风格提取结果与“添加到模板”弹窗，满足以下行为：

1. AI 返回的风格描述、适用场景均为中文；适用场景限制为 **3–5 个简短标签**。
2. 从风格提取结果添加模板时：
   - 模型 ID 可编辑，初始值固定为 `gpt-image-2`；不再沿用风格识别模型 ID。
   - 图片名称初始留空，并保持必填校验。
   - 分类使用两级选择：一级分类写入模板数据的 `featureType`，二级分类写入 `category`；必须先选择一级分类，再选择二级分类。

## 实施步骤

1. **收紧风格提取 AI 输出约束** — `src/main/services/ai.ts`
   - 在两种风格提取模式的提示词中明确要求：`styleDescription` 和 `useCases` 均使用中文。
   - 明确 `useCases` 必须返回 3 至 5 个、每项为适合 UI 标签展示的短场景词（而非句子或长描述）。
   - 扩展 `normalizeStyleResult` 的归一化：清理空白、去重，并把标签数量截断到最多 5 个；若不足 3 个则将其作为结构化结果不完整处理并返回现有的用户可见失败提示。这样即使模型没有完全遵循提示词，也不会在界面展示不符合数量要求的场景。
   - 保持现有 JSON 协议、模型调用链、IPC 返回类型和结果卡渲染机制不变。

2. **改造“添加到模板”表单状态与交互** — `src/renderer/src/pages/StyleExtractionPage.vue`
   - 将当前单一 `category` 表单状态替换为 `featureType`（一级分类）与 `category`（二级分类）。
   - 一级分类直接采用既有模板数据字段及其现有有效值：`legacy`、`hairstyle`、`emoji-pack`、`avatar`、`outfit`；使用中文标签呈现。
   - 保留现有七项人像场景作为 `legacy` 下的固定二级分类；其余一级分类的二级选项根据 `listConfig().templates` 中同一 `featureType` 的已有 `category` 聚合生成，避免凭空写入未定义的分类体系。
   - 一级分类变更时清空二级分类；二级选择器在未选择一级分类时禁用并显示引导文案，确保操作顺序为“一级 → 二级”。
   - 在弹窗中新增“模型 ID”文本输入，默认/重置为 `gpt-image-2`，并保存用户修改后的非空值。
   - 图片名称的打开、重置逻辑改为初始空字符串，移除基于上传文件名自动生成名称的行为。
   - 更新必填校验：一级分类、二级分类、图片名称、模型 ID 均需校验；保留标签解析、图片保存、错误展示和异步提交状态。
   - 提交时将 `featureType` 写入 `saveTemplate` payload，将 `category` 写入二级分类；`modelId` 使用表单输入值，而不是 `result.modelId`。结果卡中的“模型”继续可表示本次识别实际使用的模型，避免混淆识别来源与模板生成模型。

3. **同步前端模板数据类型** — `src/renderer/src/pages/StyleExtractionPage.vue`（如类型声明需要则同步 `src/renderer/src/types/window.d.ts`）
   - 为从 `listConfig` 读取的模板行补充可选 `featureType` 字段，并对历史记录中缺失的该字段按数据库默认值 `legacy` 处理。
   - 复用现有 `SaveTemplatePayload.featureType` 合同，不新增 IPC 通道或数据库 schema 变更；主进程的 `app:save-template` 已支持写入该字段。

4. **更新功能文档** — `docs/features/style-extraction.md`
   - 将 AI 请求约束补充为：中文输出、3–5 个简短场景标签。
   - 将当前已实现的“用户手动添加到模板”能力及两级分类/模型 ID 默认规则同步到功能说明，消除文档中“未纳入模板保存”的过期表述。

5. **验证**
   - 运行 `npm run typecheck`。
   - 运行 `npm run build`，确认 Electron 主进程、preload 和 Vue 渲染进程均可构建。
   - 手动核验弹窗：名称为空、模型 ID 默认为 `gpt-image-2`、一级分类切换会重置并过滤二级分类、保存记录的 `featureType/category/modelId` 与选择值一致。
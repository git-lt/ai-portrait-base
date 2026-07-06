# 底片工坊产品开发文档

内部项目代号：`PortraitBase`

## 1. 产品概述

底片工坊当前版本是一款桌面端 Electron 人像工作台。用户上传一张照片后，系统先生成一张真实保留型的证件照底片，后续再基于这张底片延展其它人像类型。

第一版聚焦“生成合格的证件照底片”，不做复杂图片编辑器，不做手动抠图、美颜、补光、精细换装，也不承诺严格证件审核合规。

产品定位句：

> 上传一张照片，先生成一张合格的证件照底片，再作为后续人像延展的基础素材。

## 2. 目标用户

第一版目标用户为个人用户。

典型场景：

- 想把普通照片先规范成一张证件照底片。
- 需要一张真实保留型、端正干净的人像底图。
- 后续希望基于同一张底片再扩展其它人像类型。

暂不优先服务：

- 照相馆和摄影工作室。
- 企业批量员工照。
- 政务、签证、考试等严格合规证件照场景。

## 3. MVP 范围

### 3.1 第一版包含

- 桌面端 Electron 工作台。
- 极简上传首页。
- 本地文件导入。
- 上传照片质量检测。
- 参数选择：背景色、尺寸。
- AI 参考原图重新生成证件照底片。
- 每次生成 1 张主图。
- 本地任务队列。
- 前端轮询任务状态。
- 结果页下载无水印图片。
- 极简管理后台。
- AI Provider 配置中心。
- 多 provider、多 baseUrl、多 apiKey 配置。
- 模型分层路由。
- 单次任务成本计算。
- 每日与每模型成本汇总。
- 后台风控和限流。

### 3.2 第一版不包含

- 复杂美颜。
- 手动抠图。
- 手动补光。
- 精细图片编辑器。
- 严格证件照规格库。
- 订阅会员或付费下载。
- 原生 iOS / Android App。
- 微信小程序。
- 多图候选结果。
- 复杂派生编辑器。

## 4. 产品原则

- 首页直接进入上传，不做复杂营销页。
- 用户侧免费、无水印、不展示次数限制。
- 后台保留风控、限流和成本控制。
- 真实保留用户身份，不明显改变五官、年龄、脸型、发型。
- 用 AI 提示词控制背景和尺寸，不提供传统抠图编辑器。
- 先生成一张证件照底片，再做其他派生能力。

## 5. 用户流程

### 5.1 主流程

1. 用户进入首页。
2. 上传单张照片。
3. 系统进行质量检测。
4. 检测通过后进入参数页。
5. 用户选择背景色、尺寸。
6. 用户提交生成任务。
7. 前端进入生成中状态并轮询任务状态。
8. 任务成功后进入结果页。
9. 用户预览、下载、重新生成。

### 5.2 失败流程

质量检测不通过时，提示用户重新上传更合适的照片。

生成失败时，用户可以：

- 重新生成。
- 返回参数页修改参数。
- 重新上传照片。

后台记录失败原因，用于 provider 成功率统计和故障排查。

## 6. 页面结构

### 6.1 用户端页面

#### 首页 / 上传页

核心元素：

- 产品名：底片工坊。
- 上传按钮。
- 简短说明：上传一张照片，生成可复用证件照底片。

#### 质量检测页

检测项：

- 是否有人脸。
- 是否只有一个主要人脸。
- 人脸是否过小。
- 是否严重模糊。
- 是否脸部明显遮挡。
- 是否光线过暗。
- 是否侧脸角度过大。

提示语原则：

- 不使用“审核失败”。
- 使用“这张照片不太适合生成，请换一张正脸清晰照”。

#### 参数选择页

参数包括：

- 尺寸：
  - 一寸。
  - 二寸。
- 背景色：
  - 白色。
  - 蓝色。
  - 红色。

不提供模型选择，不提供换装，不提供抠图，不提供补光。

#### 结果页

核心元素：

- 人像底片预览。
- 下载按钮。
- 重新生成。
- 返回修改参数。

#### 个人中心

能力：

- 历史作品。
- 手动删除作品。

### 6.2 管理后台页面

#### 工作台

展示：

- 今日任务数。
- 今日成功任务数。
- 今日失败任务数。
- 今日估算成本。
- 当前启用 provider。
- 当前异常 provider。

#### 生成任务

支持查看：

- 任务 ID。
- 用户 ID / deviceId。
- 上传时间。
- 任务状态。
- 使用 provider。
- 使用模型。
- 尺寸。
- 背景色。
- 成本。
- 错误原因。

#### AI Provider 配置

支持配置多个 provider：

- provider 名称。
- 协议类型。
- apiBaseUrl。
- apiKey。
- 模型列表。
- 模型能力。
- 启用状态。
- 优先级。
- fallback 顺序。
- 备注。

第一版优先按 OpenAI 兼容协议设计。非兼容接口通过 adapter 扩展。

#### 模型路由

支持按功能配置模型：

- 证件照底片生成。
- 质量检测 / 视觉检测。

模型分层：

- 基础层：低成本、快响应。
- 高质量层：用于关键生成人像底片。
- 兜底层：主模型失败后 fallback。

#### 计费配置

支持配置不同模型的计费规则。

费用展示粒度：

- 单次任务成本。
- 每日成本汇总。
- 每模型成本汇总。

#### 风控配置

支持：

- IP 级频控。
- deviceId 级频控。
- accountId 级频控。
- 上传文件大小限制。
- 任务并发限制。
- provider 熔断开关。
- 功能开关。

用户侧不展示次数限制，但后台保留异常限流。

## 7. AI 生成设计

### 7.1 生成方式

第一版采用“参考原图重新生成”。

输入：

- 用户上传照片。
- 尺寸。
- 背景色。
- 生成约束。

输出：

- 1 张真实保留型人像底片。

约束：

- 保持人物身份一致。
- 保持五官、脸型、年龄、发型、气质一致。
- 不明显美颜。
- 不明显改年龄。
- 不明显改发型。
- 不明显改变脸部结构。
- 背景按用户选择生成。

### 7.2 Provider 协议

第一版按 OpenAI 兼容协议优先设计。

Provider 基础字段：

- `name`
- `protocol`
- `apiBaseUrl`
- `apiKey`
- `enabled`
- `priority`
- `timeoutMs`
- `rateLimit`
- `fallbackProviderIds`

模型基础字段：

- `providerId`
- `modelName`
- `capabilities`
- `qualityTier`
- `enabled`
- `pricingRules`

能力类型：

- `image_generate`
- `image_edit`
- `vision_check`
- `text`

非兼容 provider 通过 adapter 层接入，业务层不直接依赖具体供应商 SDK。

### 7.3 模型路由

路由输入：

- 功能类型。
- 用户参数。
- 任务优先级。
- provider 状态。
- 成本策略。

路由输出：

- provider。
- model。
- fallback provider/model 列表。

路由规则：

- 证件照底片默认走高质量层。
- provider 失败或超时后进入 fallback。
- 后台可手动禁用 provider 或模型。

## 8. 任务队列

### 8.1 任务状态

- `pending`：等待中。
- `running`：生成中。
- `succeeded`：成功。
- `failed`：失败。
- `canceled`：已取消。
- `timeout`：超时。

### 8.2 任务记录

每次生成任务记录：

- 任务 ID。
- userId。
- deviceId。
- 上传图片 ID。
- 参数快照。
- provider ID。
- model ID。
- prompt 快照。
- 状态。
- 开始时间。
- 结束时间。
- 耗时。
- 输入 token。
- 输出 token。
- 图片数量。
- 单次任务成本。
- 错误码。
- 错误信息。

## 9. 数据模型草案

### 9.1 User

- `id`
- `email`
- `createdAt`
- `lastLoginAt`

### 9.2 Device

- `id`
- `deviceId`
- `userId`
- `ip`
- `userAgent`
- `createdAt`
- `lastSeenAt`

### 9.3 UploadAsset

- `id`
- `userId`
- `deviceId`
- `storageKey`
- `mimeType`
- `fileSize`
- `width`
- `height`
- `faceCheckResult`
- `expiresAt`
- `createdAt`

### 9.4 GenerationTask

- `id`
- `userId`
- `deviceId`
- `uploadAssetId`
- `taskType`
- `status`
- `params`
- `providerId`
- `modelId`
- `promptSnapshot`
- `cost`
- `startedAt`
- `finishedAt`
- `errorCode`
- `errorMessage`
- `createdAt`

### 9.5 GeneratedAsset

- `id`
- `taskId`
- `userId`
- `deviceId`
- `storageKey`
- `width`
- `height`
- `mimeType`
- `expiresAt`
- `createdAt`

### 9.6 AiProvider

- `id`
- `name`
- `protocol`
- `apiBaseUrl`
- `apiKeyEncrypted`
- `enabled`
- `priority`
- `timeoutMs`
- `createdAt`
- `updatedAt`

### 9.7 AiModel

- `id`
- `providerId`
- `name`
- `capabilities`
- `qualityTier`
- `pricingRules`
- `enabled`
- `createdAt`
- `updatedAt`

### 9.8 CostDailySummary

- `id`
- `date`
- `providerId`
- `modelId`
- `taskType`
- `taskCount`
- `successCount`
- `failureCount`
- `totalCost`

## 10. 接口清单草案

### 10.1 用户端接口

- `POST /api/device/init`
  - 初始化或刷新游客 deviceId。
- `POST /api/auth/email/request-code`
  - 请求邮箱验证码。
- `POST /api/auth/email/login`
  - 邮箱登录。
- `POST /api/uploads`
  - 上传照片。
- `POST /api/uploads/:id/check`
  - 执行质量检测。
- `POST /api/generation-tasks`
  - 创建生成任务。
- `GET /api/generation-tasks/:id`
  - 查询任务状态。
- `GET /api/generated-assets/:id`
  - 获取生成结果。
- `GET /api/me/assets`
  - 获取历史作品。
- `DELETE /api/me/assets/:id`
  - 删除作品。

### 10.2 后台接口

- `GET /admin/api/dashboard`
- `GET /admin/api/generation-tasks`
- `GET /admin/api/generation-tasks/:id`
- `GET /admin/api/ai-providers`
- `POST /admin/api/ai-providers`
- `PATCH /admin/api/ai-providers/:id`
- `DELETE /admin/api/ai-providers/:id`
- `GET /admin/api/ai-models`
- `POST /admin/api/ai-models`
- `PATCH /admin/api/ai-models/:id`
- `GET /admin/api/costs/daily`
- `GET /admin/api/costs/models`
- `PATCH /admin/api/risk-config`

## 11. 技术方案

### 11.1 前端

- 技术栈：Electron + Vue 3。
- 桌面工作台优先。
- 管理台与生成台同仓。

### 11.2 后端

- 技术栈：Node.js。
- 数据库：开发期可 SQLite。
- 队列：本地任务队列或轻量进程内队列。
- 对象存储：本地文件目录。
- 管理后台：可与主程序同仓，先做极简桌面管理页。

### 11.3 存储策略

- 游客原图：最多保存 24 小时。
- 游客生成结果：最多保存 24 小时。
- 登录用户原图：默认不长期保存，最多 7 天。
- 登录用户生成结果：保存 30 天。
- 用户可手动删除。
- 后台定时清理过期文件。

## 12. 内容安全与隐私

### 12.1 上传限制

限制或拦截：

- 未检测到清晰人脸。
- 多人合照。
- 严重模糊。
- 明显遮挡。
- 裸露、色情、暴力、血腥内容。
- 证件、银行卡等非人像敏感材料。

儿童照片不做产品侧限制，但需在用户协议中说明用户应拥有照片使用权，未成年人照片应由监护人或授权用户上传。

### 12.2 隐私策略

原则：

- 明确告知照片保存周期。
- 支持用户删除作品。
- 不将用户照片用于模型训练，除非另行明确授权。
- apiKey 明文保存到系统配置目录。
- 后台操作记录审计。

## 13. 免费策略与风控

用户侧：

- 免费使用。
- 无水印。
- 不展示明确次数限制。

后台侧：

- IP / deviceId / accountId 频控。
- 异常高频自动限流。
- 任务队列排队。
- provider 成本监控。
- provider 异常自动熔断。
- 文件大小限制，建议单张不超过 10MB。

## 14. 版本规划

### V0.1 产品原型

- 完成页面原型。
- 完成用户主流程。
- 完成后台信息架构。
- 确定 AI provider 接口抽象。

### V0.2 MVP 开发

- Electron 桌面端。
- Node.js API。
- 上传、检测、生成、结果下载。
- 本地任务队列。
- AI Provider 配置。
- 成本记录。
- 极简后台。

### V0.3 风格扩展

- 更多背景模板。
- 更多尺寸模板。

### V0.4 后续扩展

- 其它人像派生能力。
- 登录用户长期作品库。

## 15. 待确认事项

- 第一批 AI provider 列表。
- 图片质量检测使用本地算法还是 AI vision 模型。
- 管理后台是否需要独立前端项目。
- 是否需要接入邮件服务商。

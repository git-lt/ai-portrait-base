export {};

type UploadImagePayload = {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  width?: number;
  height?: number;
};
type UploadImageResult =
  | { ok: true; path: string; originalName: string; mimeType: string; width: number; height: number; size: number }
  | { ok: false; error: string };

type StyleExtractionMode = 'reconstruct' | 'transfer';
type PromptConversionMode = 'general' | 'portrait';
type StyleExtractionResult =
  | {
      ok: true;
      styleName: string;
      styleDescription: string;
      useCases: string[];
      modelId: string;
      latencyMs: number;
    }
  | { ok: false; error: string };
type PromptConversionResult =
  | {
      ok: true;
      prompt: string;
      summary: string;
      constraints: string[];
      modelId: string;
      latencyMs: number;
    }
  | { ok: false; error: string };

/** 模型分类 */
export type ModelCategory = 'image-recognition' | 'image-generation';

/** 供应商协议类型 */
export type ProviderProtocol = 'openai' | 'gemini';

/** 模型配置（对应 model_configs 表） */
export type ModelConfig = {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  category: ModelCategory;
  remark?: string | null;
  enabled: number;
  isDefault: number;
  providerId?: string | null;
  createdAt: string;
  updatedAt: string;
};

/** 供应商（对应 providers 表） */
export type Provider = {
  id: string;
  name: string;
  protocol: ProviderProtocol;
  apiBaseUrl: string;
  apiKey: string;
  category: ModelCategory;
  type: string;
  enabled: number;
  priority: number;
  createdAt: string;
  updatedAt: string;
};

type SaveProviderPayload = {
  id: string;
  name: string;
  protocol: ProviderProtocol;
  apiBaseUrl: string;
  apiKey: string;
  category: ModelCategory;
  type?: string;
  enabled?: number;
  priority?: number;
  createdAt?: string;
};

type ProviderModelDraftPayload = {
  id: string;
  modelId: string;
  remark?: string;
  isDefault?: boolean;
  createdAt?: string;
};

type SaveProviderWithModelsPayload = {
  provider: SaveProviderPayload;
  models: ProviderModelDraftPayload[];
};

type ProviderUsageResult =
  | {
      ok: true;
      todayCost: number;
      balance: number;
      unit: string;
      isValid: boolean;
      planName?: string;
    }
  | { ok: false; error: string };

type ProviderUsageMap = Record<string, ProviderUsageResult>;

type SaveModelPayload = {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  category: ModelCategory;
  remark?: string;
  enabled?: number;
  isDefault?: boolean;
  providerId?: string | null;
  createdAt?: string;
};

type SaveModelResult = { ok: true } | { ok: false; error: string };

type ImageQuality = 'low' | 'medium' | 'high';
type ResolutionTier = '1k' | '2k' | '4k';
type AspectRatio =
  | '1:1'
  | '16:9'
  | '9:16'
  | '4:3'
  | '3:4'
  | '3:2'
  | '2:3'
  | '4:5'
  | '5:4';

type ImageGenOptions = {
  quality?: ImageQuality;
  resolution?: ResolutionTier;
  aspectRatio?: AspectRatio;
};

type TestModelPayload = {
  category: ModelCategory;
  protocol?: ProviderProtocol;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  modelConfigId?: string;
  prompt: string;
  imagePath?: string;
  imageGen?: ImageGenOptions;
};

type TestModelResult =
  | {
      ok: true;
      kind: 'text' | 'image';
      content: string;
      savedPath?: string;
      mimeType?: string;
      latencyMs: number;
    }
  | { ok: false; error: string };

type TestGeneration = {
  id: string;
  filePath: string;
  prompt: string;
  modelConfigId?: string | null;
  modelId: string;
  providerId?: string | null;
  providerName?: string | null;
  params: string;
  createdAt: string;
};

type SaveTemplatePayload = {
  id: string;
  category: string;
  name: string;
  params?: Record<string, unknown>;
  prompt: string;
  sampleImages?: string[];
  coverImage?: string | null;
  modelId?: string;
  tags?: string[];
  featureType?: 'legacy' | 'hairstyle' | 'emoji-pack' | 'avatar' | 'outfit';
  sortOrder?: number;
  enabled: number;
  createdAt?: string;
};

/** 日志级别 */
type LogLevel = 'info' | 'warn' | 'error';

/** 单条日志条目 */
type LogEntry = {
  ts: number;
  level: LogLevel;
  source: string;
  message: string;
  meta?: unknown;
};

type GetLogsResult = { entries: LogEntry[]; serverTime: number };

/** 缓存目录统计（uploads / outputs） */
type CacheDirStats = { size: number; files: number; dir: string };
export type CacheStats = {
  uploads: CacheDirStats;
  outputs: CacheDirStats;
  totalSize: number;
  totalFiles: number;
};

/** 仪表盘统计（与 src/main/services/stats.ts 的 DashboardStats 一一对应） */
export type DashboardStats = {
  range: string;
  totals: {
    generated: number;
    succeeded: number;
    failed: number;
    pending: number;
    successRate: number;
    totalCost: number;
    avgDurationSec: number | null;
    firstUsedAt: string | null;
    lastUsedAt: string | null;
  };
  daily: Array<{ date: string; count: number; cost: number }>;
  byCategory: Array<{ category: string; count: number }>;
  byModel: Array<{ modelId: string; name: string | null; count: number; failed: number; cost: number }>;
};

type HistoryItem = {
  id: string;
  category: string;
  displayCategory: string;
  displayFeatureType: 'legacy' | 'hairstyle' | 'emoji-pack' | 'avatar' | 'outfit';
  templateId: string;
  templateName: string | null;
  templateCategory: string | null;
  templateFeatureType: 'legacy' | 'hairstyle' | 'emoji-pack' | 'avatar' | 'outfit' | null;
  outputPath: string;
  params: string;
  createdAt: string;
  finishedAt: string | null;
  title: string | null;
};

declare global {
  interface Window {
    portraitbase: {
      getPaths: () => Promise<Record<string, unknown>>;
      listConfig: () => Promise<Record<string, unknown>>;
      saveProvider: (provider: SaveProviderPayload) => Promise<{ ok: boolean }>;
      saveProviderWithModels: (payload: SaveProviderWithModelsPayload) => Promise<{ ok: boolean; error?: string }>;
      listProviders: () => Promise<Provider[]>;
      listProviderUsage: () => Promise<ProviderUsageMap>;
      deleteProvider: (providerId: string) => Promise<{ ok: boolean; error?: string }>;
      saveTemplate: (template: SaveTemplatePayload) => Promise<{ ok: boolean }>;
      importImage: (filePath: string) => Promise<{ ok: boolean; path: string }>;
      uploadImage: (payload: UploadImagePayload) => Promise<UploadImageResult>;
      deleteUpload: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
      extractStyle: (payload: { imagePath: string; mode: StyleExtractionMode }) => Promise<StyleExtractionResult>;
      convertPrompt: (payload: { sourcePrompt: string; mode: PromptConversionMode }) => Promise<PromptConversionResult>;
      createTask: (payload: unknown) => Promise<unknown>;
      listTasks: () => Promise<unknown[]>;
      listHistory: () => Promise<HistoryItem[]>;
      listAssets: () => Promise<unknown[]>;
      deleteHistoryTask: (taskId: string) => Promise<{ ok: boolean; error?: string }>;
      deleteAsset: (assetId: string) => Promise<{ ok: boolean }>;
      deleteTemplate: (templateId: string) => Promise<{ ok: boolean }>;
      saveTemplateImage: (payload: { bytes: Uint8Array; fileName: string; mimeType: string }) =>
        Promise<{ ok: true; path: string; mimeType: string; size: number } | { ok: false; error: string }>;
      openDialog: (options: unknown) => Promise<unknown>;
      readFileData: (filePath: string) => Promise<{ ok: true; dataUrl: string; mimeType: string } | { ok: false; error: string }>;
      revealFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
      openFolder: (folderPath: string) => Promise<{ ok: boolean; error?: string }>;
      listTestImages: () => Promise<{ files: string[]; dir: string }>;
      listTestGenerations: () => Promise<TestGeneration[]>;
      deleteTestImage: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
      listModels: () => Promise<ModelConfig[]>;
      saveModel: (model: SaveModelPayload) => Promise<SaveModelResult>;
      setDefaultModel: (payload: { id: string; category: string }) => Promise<{ ok: boolean; error?: string }>;
      deleteModel: (modelId: string) => Promise<{ ok: boolean; error?: string }>;
      testModel: (payload: TestModelPayload) => Promise<TestModelResult>;
      log: (level: LogLevel, source: string, message: string, meta?: unknown) => Promise<{ ok: boolean }>;
      getLogs: (opts?: { since?: number; level?: string; limit?: number }) => Promise<GetLogsResult>;
      getLogFilePath: () => Promise<{ path: string }>;
      getSetting: (key: string) => Promise<string | null>;
      setSetting: (payload: { key: string; value: string }) => Promise<{ ok: boolean; error?: string }>;
      getTemplatesDir: () => Promise<{ path: string; default: string }>;
      setTemplatesDir: (dir: string) =>
        Promise<{ ok: true; path: string } | { ok: false; error: string }>;
      getOutputsDir: () => Promise<{ path: string; default: string }>;
      setOutputsDir: (dir: string) =>
        Promise<{ ok: true; path: string } | { ok: false; error: string }>;
      getCacheStats: () => Promise<CacheStats>;
      getDashboardStats: () => Promise<DashboardStats>;
      clearCache: (target: 'uploads' | 'outputs' | 'all') =>
        Promise<{ ok: true; cleared: number; skipped: string[] } | { ok: false; error: string }>;
      windowMinimize: () => Promise<void>;
      windowToggleMaximize: () => Promise<{ maximized: boolean }>;
      windowIsMaximized: () => Promise<{ maximized: boolean }>;
      windowClose: () => Promise<void>;
    };
  }
}

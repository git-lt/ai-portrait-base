import { DatabaseService } from './database.js';
import { FileService } from './files.js';
import { LoggerService } from './logger.js';
import fs from 'node:fs';
import path from 'node:path';

export type TestModelCategory = 'image-recognition' | 'image-generation';
export type ProviderProtocol = 'openai' | 'gemini';

export type ImageQuality = 'low' | 'medium' | 'high';
export type ResolutionTier = '1k' | '2k' | '4k';
export type AspectRatio =
  | '1:1'
  | '16:9'
  | '9:16'
  | '4:3'
  | '3:4'
  | '3:2'
  | '2:3'
  | '4:5'
  | '5:4';

export type ImageGenOptions = {
  quality?: ImageQuality;
  resolution?: ResolutionTier;
  aspectRatio?: AspectRatio;
};

/** 分辨率档位对应长边像素 */
const RESOLUTION_LONG_EDGE: Record<ResolutionTier, number> = {
  '1k': 1024,
  '2k': 2048,
  '4k': 4096
};

/** 由分辨率档位 + 比例计算 OpenAI 标准的 size 字段（"{w}x{h}"，长边对齐档位） */
function computeSize(resolution: ResolutionTier, ratio: AspectRatio): string {
  const longEdge = RESOLUTION_LONG_EDGE[resolution];
  const [w, h] = ratio.split(':').map(Number);
  let width: number;
  let height: number;
  if (w >= h) {
    width = longEdge;
    height = Math.round((longEdge * h) / w);
  } else {
    height = longEdge;
    width = Math.round((longEdge * w) / h);
  }
  // 取偶数，避免个别 Provider 对奇数尺寸报错
  if (width % 2 !== 0) width += 1;
  if (height % 2 !== 0) height += 1;
  return `${width}x${height}`;
}

export type TestModelPayload = {
  category: TestModelCategory;
  protocol?: ProviderProtocol;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  prompt: string;
  /** 输入图片在本地的绝对路径（image-recognition 必填；image-generation 可选，作图生图参考） */
  imagePath?: string;
  /** 图片生成专用参数 */
  imageGen?: ImageGenOptions;
};

export type TestModelResult =
  | {
      ok: true;
      /** text：纯文本回复；image：base64（不含 data: 前缀） */
      kind: 'text' | 'image';
      content: string;
      /** 当 kind=image 且来自远程 url 时，落盘后的本地路径 */
      savedPath?: string;
      mimeType?: string;
      latencyMs: number;
    }
  | { ok: false; error: string };

export type StyleExtractionMode = 'reconstruct' | 'transfer';
export type PromptConversionMode = 'general' | 'portrait';

export type StyleExtractionResult =
  | {
      ok: true;
      summary: string;
      keywords: string[];
      positivePrompt: string;
      negativePrompt: string;
      useCases: string[];
      modelId: string;
      latencyMs: number;
    }
  | { ok: false; error: string };

export type PromptConversionResult =
  | {
      ok: true;
      prompt: string;
      summary: string;
      constraints: string[];
      modelId: string;
      latencyMs: number;
    }
  | { ok: false; error: string };

/** 证件照生成入参 */
export type GeneratePayload = {
  inputPath: string;
  templateId: string;
  category: string;
  params: {
    prompt?: string;
    backgroundColor?: string;
    sizePreset?: string;
    resolution?: string;
    [k: string]: unknown;
  };
};

export type GenerateResult =
  | { ok: true; mimeType: string; width: number; height: number; buffer: Buffer }
  | { ok: false; error: string };

export type ProviderUsageResult =
  | {
      ok: true;
      todayCost: number;
      balance: number;
      unit: string;
      isValid: boolean;
      planName?: string;
    }
  | { ok: false; error: string };

/** 模型配置行（model_configs 表）的最小子集 */
type ModelConfigRow = {
  id: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  category: string;
  providerId?: string | null;
  protocol: ProviderProtocol;
};

type GeminiPart = {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
};

/**
 * 预处理兜底提示词：仅当 params.prefetchPrompt 为空时使用。
 * 权威默认值已移至前端（settings.prefetchPrompt），这里保留一段最小兜底，
 * 避免前端设置异常时预处理拿不到提示词。
 */
const PREFETCH_FALLBACK_PROMPT =
  '严格保持与原图完全一致的面部解剖结构、人物身份特征，保留原始表情、视线、姿势。' +
  '优化皮肤质感（影楼级轻微磨皮、去除明显瑕疵、统一肤色、矫正色温）。' +
  '将画面裁剪为半身像，比例严格 3:4 竖图，头部位于上方，保留肩部以上至胸部。';

/** 证件照生成兜底提示词（前端未传 prompt 时使用） */
const CERTIFICATE_FALLBACK_PROMPT =
  '专业证件照，正面免冠半身，五官清晰，中性表情，光线均匀，皮肤自然，高清写实，保留本人特征';

/** resolution 档位 → 与证件照 3:4 比例适配的实际尺寸（{w}x{h}，长边对齐，偶数） */
function computeCertificateSize(resolution?: string): string {
  const longEdge = resolution === '4k' ? 4096 : resolution === '1k' ? 1024 : 2048;
  // 证件照为 3:4 竖图
  const width = Math.round((longEdge * 3) / 4);
  const height = longEdge;
  return `${width % 2 ? width + 1 : width}x${height % 2 ? height + 1 : height}`;
}

export class AiService {
  constructor(
    private db: DatabaseService,
    private files: FileService,
    private logger: LoggerService
  ) {}

  async getProviderUsage(provider: { apiBaseUrl: string; apiKey: string }): Promise<ProviderUsageResult> {
    const baseUrl = this.normalizeOpenAiBaseUrl(provider.apiBaseUrl || '');
    const apiKey = (provider.apiKey || '').trim();
    if (!baseUrl || !apiKey) return { ok: false, error: '缺少 BaseUrl 或 APIKey' };

    const date = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
    const url = `${baseUrl}/usage?start_date=${date}&end_date=${date}&days=30&timezone=Asia%2FShanghai`;

    try {
      const { res } = await this.safeFetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` }
      }, 'provider-usage');
      const parsed = await this.parseJsonSafely(res, 'provider-usage');
      if (!parsed.ok) return { ok: false, error: parsed.error };
      if (!res.ok) {
        const message = typeof parsed.data?.error === 'string'
          ? parsed.data.error
          : parsed.data?.error?.message || res.statusText || `HTTP ${res.status}`;
        return { ok: false, error: message };
      }

      const data = parsed.data as {
        balance?: number;
        remaining?: number;
        unit?: string;
        isValid?: boolean;
        planName?: string;
        usage?: {
          today?: {
            actual_cost?: number;
            cost?: number;
          };
        };
      };
      const todayCost = Number(data.usage?.today?.actual_cost ?? data.usage?.today?.cost ?? 0);
      const balance = Number(data.remaining ?? data.balance ?? 0);
      return {
        ok: true,
        todayCost: Number.isFinite(todayCost) ? todayCost : 0,
        balance: Number.isFinite(balance) ? balance : 0,
        unit: data.unit || 'USD',
        isValid: data.isValid !== false,
        planName: data.planName
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * 生成图片（任务驱动入口）。
   * - 读取默认 image-generation 模型配置；
   * - 以 inputPath 为参考图走 multipart /images/edits（图生图）；
   * - 返回真实图片字节。
   */
  async generate(payload: GeneratePayload): Promise<GenerateResult> {
    if (!payload?.inputPath) return { ok: false, error: '缺少输入图片' };

    const model = this.getDefaultModel('image-generation');
    if (!model) {
      return { ok: false, error: '未配置默认的图片生成模型，请先到「设置」页配置并设为默认' };
    }

    if (!fs.existsSync(payload.inputPath)) {
      return { ok: false, error: '输入图片文件不存在' };
    }

    const protocol = this.normalizeProtocol(model.protocol);
    const baseUrl = protocol === 'gemini'
      ? this.normalizeGeminiBaseUrl(model.baseUrl.trim())
      : this.normalizeOpenAiBaseUrl(model.baseUrl.trim());
    const tag = payload.category === 'prefetch' || payload.templateId === 'prefetch-enhance' ? 'prefetch' : 'generate';

    try {
      // 预处理任务：清晰化 + 全身转半身 + 3:4 竖图，走独立的提示词
      if (payload.category === 'prefetch' || payload.templateId === 'prefetch-enhance') {
        const prefetchPrompt = (payload.params?.prefetchPrompt as string | undefined)?.trim();
        this.logger.info('AiService:prefetch', '开始预处理', {
          model: model.modelId,
          baseUrl,
          inputPath: payload.inputPath,
          promptSource: prefetchPrompt ? 'params' : 'fallback',
          prompt: (prefetchPrompt || PREFETCH_FALLBACK_PROMPT).slice(0, 160),
          protocol
        });
        if (protocol === 'gemini') {
          return await this.generateImageWithGemini(
            baseUrl,
            model.apiKey.trim(),
            model.modelId,
            prefetchPrompt || PREFETCH_FALLBACK_PROMPT,
            payload.inputPath,
            payload.params?.resolution,
            payload.params?.quality as string | undefined
          );
        }
        return await this.prefetchEnhance(
          baseUrl,
          model.apiKey.trim(),
          model.modelId,
          prefetchPrompt || PREFETCH_FALLBACK_PROMPT,
          payload.inputPath,
          payload.params?.resolution,
          payload.params?.quality as string | undefined
        );
      }

      const prompt = this.buildCertificatePrompt(payload.params || {});
      const referenceImage = typeof payload.params?.referenceImage === 'string'
        ? payload.params.referenceImage
        : undefined;
      const finalPrompt = referenceImage ? this.buildMultiImagePrompt(prompt) : prompt;

      this.logger.info('AiService:generate', '开始生成', {
        model: model.modelId,
        baseUrl,
        inputPath: payload.inputPath,
        referenceImage: referenceImage || null,
        prompt: finalPrompt.slice(0, 160),
        protocol
      });

      if (protocol === 'gemini') {
        return await this.generateImageWithGemini(
          baseUrl,
          model.apiKey.trim(),
          model.modelId,
          finalPrompt,
          payload.inputPath,
          payload.params?.resolution,
          payload.params?.quality as string | undefined,
          referenceImage,
          payload.params?.aspectRatio as string | undefined
        );
      }

      return await this.editImageForGeneration(
        baseUrl,
        model.apiKey.trim(),
        model.modelId,
        finalPrompt,
        payload.inputPath,
        payload.params?.resolution,
        payload.params?.quality as string | undefined,
        referenceImage,
        payload.params?.aspectRatio as string | undefined
      );
    } catch (err) {
      // safeFetch abort / 网络错误：统一转成失败结果，避免 UnhandledPromiseRejection
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`AiService:${tag}`, `生成失败 · ${msg}`);
      return { ok: false, error: `生成失败：${msg}` };
    }
  }

  /** 预处理增强：复用图生图 multipart 协议，提示词由调用方传入，3:4 竖图 */
  private async prefetchEnhance(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath: string,
    resolution?: string,
    quality?: string
  ): Promise<GenerateResult> {
    return this.editImageForGeneration(baseUrl, apiKey, modelId, prompt, imagePath, resolution || '2k', quality);
  }

  /**
   * 证件照最终提示词：前端已按表单选择拼装好完整 prompt，
   * 这里仅做兜底（为空时用最小默认）。
   */
  private buildCertificatePrompt(params: GeneratePayload['params']): string {
    return params.prompt?.trim() || CERTIFICATE_FALLBACK_PROMPT;
  }

  /** 多图生成时强制声明图片角色：第一张底片，第二张参考图。 */
  private buildMultiImagePrompt(prompt: string): string {
    return [
      '输入图片说明：第一张图片是底片人物身份来源，第二张图片是参考图风格、构图、姿态来源。',
      '请以第一张底片中的人物作为唯一身份来源，严格保留其面部、五官、脸型、肤色、发型、头型、身形与整体气质。',
      '请参考第二张参考图的画面风格、构图、姿态、场景、服装氛围与光线，将第二张图中的人物替换为第一张图中的人物形象。',
      prompt
    ].join('\n');
  }

  /**
   * 图生图生成（multipart /images/edits），返回图片 Buffer。
   * 与 testImageEdit 协议一致，但不落盘，直接把 base64 还原为 Buffer 返回。
   */
  private async editImageForGeneration(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath: string,
    resolution?: string,
    quality?: string,
    referenceImagePath?: string,
    aspectRatio?: string
  ): Promise<GenerateResult> {
    const buffer = fs.readFileSync(imagePath);
    const ext = imagePath.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const filename = ext === 'png' ? 'identity-base.png' : 'identity-base.jpg';

    const form = new FormData();
    form.append('model', modelId);
    form.append('prompt', prompt);
    form.append('image', new Blob([buffer], { type: mime }), filename);
    form.append('response_format', 'b64_json');
    if (referenceImagePath) {
      if (!fs.existsSync(referenceImagePath)) return { ok: false, error: '参考图文件不存在' };
      const refBuffer = fs.readFileSync(referenceImagePath);
      const refExt = referenceImagePath.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
      const refMime = refExt === 'png' ? 'image/png' : 'image/jpeg';
      const refFilename = refExt === 'png' ? 'style-reference.png' : 'style-reference.jpg';
      form.append('image', new Blob([refBuffer], { type: refMime }), refFilename);
    }
    const size = this.resolveSize({ resolution: resolution as ResolutionTier, aspectRatio: aspectRatio as AspectRatio }) || computeCertificateSize(resolution);
    form.append('size', size);
    if (quality) form.append('quality', quality);

    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form
    }, 'generate');
    if (!res.ok) return this.httpError(res, latencyMs) as Promise<GenerateResult>;

    const parsed = await this.parseJsonSafely(res, 'generate');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as { data?: Array<{ b64_json?: string; url?: string }> };
    const item = data?.data?.[0];
    if (!item) return { ok: false, error: '响应中没有生成结果' };

    if (item.b64_json) {
      return {
        ok: true,
        mimeType: 'image/png',
        width: 0,
        height: 0,
        buffer: Buffer.from(item.b64_json, 'base64')
      };
    }
    if (item.url) {
      const downloaded = await this.downloadImage(item.url, latencyMs);
      if (!downloaded.ok) return downloaded;
      return {
        ok: true,
        mimeType: downloaded.mimeType || 'image/png',
        width: 0,
        height: 0,
        buffer: Buffer.from(downloaded.content, 'base64')
      };
    }
    return { ok: false, error: '响应中未包含图片（b64_json 或 url）' };
  }

  /** 查询某分类下默认启用的模型；查不到返回 null */
  private getDefaultModel(category: 'image-generation' | 'image-recognition'): ModelConfigRow | null {
    const row = this.db.raw().prepare(
      `SELECT m.id,
              m.baseUrl,
              m.apiKey,
              m.modelId,
              m.category,
              m.providerId,
              COALESCE(p.protocol, 'openai') AS protocol
       FROM model_configs m
       LEFT JOIN providers p ON p.id = m.providerId
       WHERE m.category = ? AND m.isDefault = 1 AND m.enabled = 1
       LIMIT 1`
    ).get(category) as ModelConfigRow | undefined;
    return row ?? null;
  }

  async extractStyle(imagePath: string, mode: StyleExtractionMode): Promise<StyleExtractionResult> {
    const model = this.getDefaultModel('image-recognition');
    if (!model) return { ok: false, error: '请先在设置中配置并启用默认文本模型' };
    if (!this.isUploadImagePath(imagePath)) return { ok: false, error: '图片路径不在允许范围内' };

    const prompt = mode === 'reconstruct'
      ? [
          '分析用户上传图片，并生成尽可能还原原图主体、场景、构图、光线、色调和视觉风格的图片生成提示词。',
          '只描述图片可见信息，不推断人物身份、地域、职业等不可见属性。',
          '只返回 JSON，不要 Markdown。',
          'JSON 格式：{"summary":"string","keywords":["string"],"positivePrompt":"string","negativePrompt":"string","useCases":["string"]}'
        ].join('\n')
      : [
          '分析用户上传图片，并生成可迁移到其他题材的视觉风格提示词。',
          '必须弱化或移除具体人物、物体、品牌、地点和情节，只保留画风、色彩、光影、镜头感、构图、材质、氛围与画质。',
          '只返回 JSON，不要 Markdown。',
          'JSON 格式：{"summary":"string","keywords":["string"],"positivePrompt":"string","negativePrompt":"string","useCases":["string"]}'
        ].join('\n');
    const response = await this.runTextModel(model, prompt, imagePath);
    if (!response.ok) return response;
    const parsed = this.normalizeStyleResult(response.content);
    if (!parsed.ok) {
      this.logger.warn('AiService', '风格提取结果解析失败', { mode, modelId: model.modelId });
      return parsed;
    }
    this.logger.info('AiService', '风格提取完成', { mode, modelId: model.modelId, latencyMs: response.latencyMs });
    return { ok: true, ...parsed.data, modelId: model.modelId, latencyMs: response.latencyMs };
  }

  async convertPrompt(sourcePrompt: string, mode: PromptConversionMode): Promise<PromptConversionResult> {
    const model = this.getDefaultModel('image-recognition');
    if (!model) return { ok: false, error: '请先在设置中配置并启用默认文本模型' };
    const source = sourcePrompt.trim();
    if (source.length < 5 || source.length > 4000) return { ok: false, error: '提示词长度应为 5 至 4000 个字符' };

    const instruction = mode === 'general'
      ? [
          '将用户提供的描述或粗糙提示词优化为可直接用于图片生成的中文提示词。',
          '保留核心意图，补全主体、场景、构图、光线、色调、风格与细节，但不要虚构重要事实。',
          '只返回 JSON，不要 Markdown。',
          'JSON 格式：{"prompt":"string","summary":"string","constraints":["string"]}'
        ].join('\n')
      : [
          '将用户提供的人像写真提示词改写为适合指定人物形象生成的中文提示词。',
          '保留原始场景、服装、姿态、光线、构图、比例和风格要求。必须要求保留指定人物真实面部、五官、脸型、肤色、发型、头型、身形和整体气质，不改变人物身份，不过度美颜。',
          '不得推断未提供的人物特征；使用“人物”“指定人物”“该人物”等性别中立表达，不得出现男性、女性、男士、女士、美女、帅哥等词。',
          '只返回 JSON，不要 Markdown。',
          'JSON 格式：{"prompt":"string","summary":"string","constraints":["string"]}'
        ].join('\n');
    const response = await this.runTextModel(model, `${instruction}\n\n用户原始提示词：\n${source}`);
    if (!response.ok) return response;
    const parsed = this.normalizePromptResult(response.content);
    if (!parsed.ok) {
      this.logger.warn('AiService', '提示词转换结果解析失败', { mode, modelId: model.modelId });
      return parsed;
    }
    this.logger.info('AiService', '提示词转换完成', { mode, modelId: model.modelId, latencyMs: response.latencyMs });
    return { ok: true, ...parsed.data, modelId: model.modelId, latencyMs: response.latencyMs };
  }

  private async runTextModel(model: ModelConfigRow, prompt: string, imagePath?: string): Promise<TestModelResult> {
    const baseUrl = model.protocol === 'gemini'
      ? this.normalizeGeminiBaseUrl(model.baseUrl)
      : this.normalizeOpenAiBaseUrl(model.baseUrl);
    if (!baseUrl || !model.apiKey || !model.modelId) return { ok: false, error: '默认文本模型配置不完整' };
    try {
      if (model.protocol === 'gemini') {
        return await this.testGeminiTextOrVision(baseUrl, model.apiKey, model.modelId, prompt, imagePath);
      }
      return await this.testVision(baseUrl, model.apiKey, model.modelId, prompt, imagePath);
    } catch (err) {
      return { ok: false, error: `请求失败：${err instanceof Error ? err.message : String(err)}` };
    }
  }

  private isUploadImagePath(imagePath: string): boolean {
    const resolved = path.resolve(imagePath);
    const uploadsDir = this.files.getPaths().uploadsDir;
    const relative = path.relative(uploadsDir, resolved);
    if (!imagePath || relative.startsWith('..') || path.isAbsolute(relative) || !fs.existsSync(resolved)) return false;
    const data = this.readImageData(resolved);
    return data.ok;
  }

  private extractStructuredJson(content: string): unknown | null {
    const trimmed = content.trim();
    const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    const raw = fenced?.[1] || trimmed;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private normalizeStringList(value: unknown): string[] | null {
    if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) return null;
    return value.map((item) => item.trim()).filter(Boolean);
  }

  private normalizeStyleResult(content: string): { ok: true; data: Omit<Extract<StyleExtractionResult, { ok: true }>, 'ok' | 'modelId' | 'latencyMs'> } | { ok: false; error: string } {
    const value = this.extractStructuredJson(content) as Record<string, unknown> | null;
    if (!value || typeof value.summary !== 'string' || typeof value.positivePrompt !== 'string') {
      return { ok: false, error: '模型未返回可识别的结构化风格结果，请重试' };
    }
    const keywords = this.normalizeStringList(value.keywords);
    const useCases = this.normalizeStringList(value.useCases);
    if (!keywords || !useCases) return { ok: false, error: '模型返回的风格结果字段不完整，请重试' };
    return { ok: true, data: { summary: value.summary.trim(), keywords, positivePrompt: value.positivePrompt.trim(), negativePrompt: typeof value.negativePrompt === 'string' ? value.negativePrompt.trim() : '', useCases } };
  }

  private normalizePromptResult(content: string): { ok: true; data: Omit<Extract<PromptConversionResult, { ok: true }>, 'ok' | 'modelId' | 'latencyMs'> } | { ok: false; error: string } {
    const value = this.extractStructuredJson(content) as Record<string, unknown> | null;
    if (!value || typeof value.prompt !== 'string' || typeof value.summary !== 'string') {
      return { ok: false, error: '模型未返回可识别的结构化提示词结果，请重试' };
    }
    const constraints = this.normalizeStringList(value.constraints);
    if (!constraints) return { ok: false, error: '模型返回的提示词结果字段不完整，请重试' };
    return { ok: true, data: { prompt: value.prompt.trim(), summary: value.summary.trim(), constraints } };
  }

  /**
   * 测试模型连通性与可用性。按分类分派到不同协议：
   * - image-recognition：OpenAI 兼容 /chat/completions（多模态，图片必填）
   * - image-generation：有参考图 → /images/edits（图生图）；无图 → /images/generations（文生图）
   */
  async testModel(payload: TestModelPayload): Promise<TestModelResult> {
    const protocol = this.normalizeProtocol(payload.protocol);
    const baseUrl = protocol === 'gemini'
      ? this.normalizeGeminiBaseUrl((payload.baseUrl || '').trim())
      : this.normalizeOpenAiBaseUrl((payload.baseUrl || '').trim());
    const apiKey = (payload.apiKey || '').trim();
    const modelId = (payload.modelId || '').trim();
    const prompt = (payload.prompt || '').trim();

    if (!baseUrl) return { ok: false, error: '缺少 BaseUrl' };
    if (!apiKey) return { ok: false, error: '缺少 APIKey' };
    if (!modelId) return { ok: false, error: '缺少模型ID' };
    if (!prompt) return { ok: false, error: '缺少测试 Prompt' };

    this.logger.info('AiService', 'testModel 开始', {
      category: payload.category,
      protocol,
      model: modelId,
      baseUrl,
      prompt: prompt.slice(0, 120),
      imagePath: payload.imagePath || null,
      imageGen: payload.imageGen || undefined
    });

    try {
      if (protocol === 'gemini') {
        switch (payload.category) {
          case 'image-recognition':
            return await this.testGeminiTextOrVision(baseUrl, apiKey, modelId, prompt, payload.imagePath);
          case 'image-generation':
            return await this.testGeminiImageGeneration(baseUrl, apiKey, modelId, prompt, payload.imagePath, payload.imageGen);
          default:
            return { ok: false, error: `不支持的模型分类：${payload.category}` };
        }
      }

      switch (payload.category) {
        case 'image-recognition':
          return await this.testVision(baseUrl, apiKey, modelId, prompt, payload.imagePath);
        case 'image-generation':
          return await this.testImageGeneration(baseUrl, apiKey, modelId, prompt, payload.imagePath, payload.imageGen);
        default:
          return { ok: false, error: `不支持的模型分类：${payload.category}` };
      }
    } catch (err) {
      // safeFetch abort / 网络错误：统一转成失败结果，避免 UnhandledPromiseRejection
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error('AiService', `测试失败 · ${msg}`);
      return { ok: false, error: `测试失败：${msg}` };
    }
  }

  /* ---------------- Gemini 原生协议 ---------------- */
  private async testGeminiTextOrVision(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath?: string
  ): Promise<TestModelResult> {
    const parts: GeminiPart[] = [{ text: prompt }];
    if (imagePath) {
      const imageData = this.readImageData(imagePath);
      if (!imageData.ok) return { ok: false, error: imageData.error };
      parts.push({
        inlineData: {
          mimeType: imageData.mimeType,
          data: imageData.b64
        }
      });
    }

    const { res, latencyMs } = await this.safeFetch(this.geminiGenerateContentUrl(baseUrl, modelId), {
      method: 'POST',
      headers: this.geminiJsonHeaders(apiKey),
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts
          }
        ]
      })
    }, imagePath ? 'gemini-vision' : 'gemini-text');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, imagePath ? 'gemini-vision' : 'gemini-text');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const content = this.extractGeminiText(parsed.data);
    if (!content) return { ok: false, error: '响应中没有有效的文本内容' };
    return { ok: true, kind: 'text', content, latencyMs };
  }

  private async testGeminiImageGeneration(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath?: string,
    opts?: ImageGenOptions
  ): Promise<TestModelResult> {
    const result = await this.requestGeminiImage(baseUrl, apiKey, modelId, prompt, {
      imagePath,
      resolution: opts?.resolution,
      quality: opts?.quality,
      aspectRatio: opts?.aspectRatio,
      tag: imagePath ? 'gemini-edit' : 'gemini-gen'
    });
    if (!result.ok) return result;

    return {
      ok: true,
      kind: 'image',
      content: result.buffer.toString('base64'),
      mimeType: result.mimeType,
      savedPath: this.saveTestImage(result.buffer, result.mimeType),
      latencyMs: result.latencyMs
    };
  }

  private async generateImageWithGemini(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath: string,
    resolution?: string,
    quality?: string,
    referenceImagePath?: string,
    aspectRatio?: string
  ): Promise<GenerateResult> {
    const result = await this.requestGeminiImage(baseUrl, apiKey, modelId, prompt, {
      imagePath,
      referenceImagePath,
      resolution,
      quality,
      aspectRatio,
      tag: 'gemini-generate'
    });
    if (!result.ok) return { ok: false, error: result.error };
    return {
      ok: true,
      mimeType: result.mimeType,
      width: 0,
      height: 0,
      buffer: result.buffer
    };
  }

  private async requestGeminiImage(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    opts: {
      imagePath?: string;
      referenceImagePath?: string;
      resolution?: string;
      quality?: string;
      aspectRatio?: string;
      tag: string;
    }
  ): Promise<{ ok: true; buffer: Buffer; mimeType: string; latencyMs: number } | { ok: false; error: string }> {
    const parts: GeminiPart[] = [{ text: this.buildGeminiImagePrompt(prompt, opts.resolution, opts.quality, opts.aspectRatio) }];
    if (opts.imagePath) {
      const imageData = this.readImageData(opts.imagePath);
      if (!imageData.ok) return { ok: false, error: imageData.error };
      parts.push({
        inlineData: {
          mimeType: imageData.mimeType,
          data: imageData.b64
        }
      });
    }
    if (opts.referenceImagePath) {
      const referenceData = this.readImageData(opts.referenceImagePath);
      if (!referenceData.ok) return { ok: false, error: `参考图${referenceData.error}` };
      parts.push({
        inlineData: {
          mimeType: referenceData.mimeType,
          data: referenceData.b64
        }
      });
    }

    const { res, latencyMs } = await this.safeFetch(this.geminiGenerateContentUrl(baseUrl, modelId), {
      method: 'POST',
      headers: this.geminiJsonHeaders(apiKey),
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts
          }
        ],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT']
        }
      })
    }, opts.tag);
    if (!res.ok) return this.httpError(res, latencyMs) as Promise<{ ok: false; error: string }>;

    const parsed = await this.parseJsonSafely(res, opts.tag);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const image = this.extractGeminiImage(parsed.data);
    if (!image) {
      const text = this.extractGeminiText(parsed.data);
      return { ok: false, error: text ? `响应中未包含图片，仅返回文本：${text.slice(0, 120)}` : '响应中未包含图片' };
    }
    return {
      ok: true,
      buffer: Buffer.from(image.data, 'base64'),
      mimeType: image.mimeType,
      latencyMs
    };
  }

  private buildGeminiImagePrompt(prompt: string, resolution?: string, quality?: string, aspectRatio?: string): string {
    const constraints: string[] = [];
    if (aspectRatio) constraints.push(`输出图片比例为 ${aspectRatio}`);
    if (resolution) {
      const longEdge = resolution === '4k' ? 4096 : resolution === '1k' ? 1024 : 2048;
      constraints.push(`长边约 ${longEdge}px`);
    }
    if (quality) constraints.push(`质量档位：${quality}`);
    if (constraints.length === 0) return prompt;
    return `${prompt}\n\n输出要求：${constraints.join('，')}。`;
  }

  private extractGeminiText(data: unknown): string {
    const candidates = (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })?.candidates || [];
    return candidates
      .flatMap((candidate) => candidate.content?.parts || [])
      .map((part) => part.text)
      .filter((text): text is string => typeof text === 'string' && text.trim().length > 0)
      .join('\n')
      .trim();
  }

  private extractGeminiImage(data: unknown): { data: string; mimeType: string } | null {
    const candidates = (data as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { data?: string; mimeType?: string };
            inline_data?: { data?: string; mime_type?: string; mimeType?: string };
          }>;
        };
      }>;
    })?.candidates || [];
    for (const part of candidates.flatMap((candidate) => candidate.content?.parts || [])) {
      const inline = part.inlineData;
      if (inline?.data) {
        return { data: inline.data, mimeType: inline.mimeType || 'image/png' };
      }
      const snakeInline = part.inline_data;
      if (snakeInline?.data) {
        return { data: snakeInline.data, mimeType: snakeInline.mime_type || snakeInline.mimeType || 'image/png' };
      }
    }
    return null;
  }

  /* ---------------- 文本对话 / 图片识别（多模态对话） ---------------- */
  private async testTextChat(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string
  ): Promise<TestModelResult> {
    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        stream: false
      })
    }, 'text-chat');

    if (!res.ok && res.status === 405) {
      return this.testTextResponses(baseUrl, apiKey, modelId, prompt);
    }
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, 'text-chat');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content) {
      return { ok: false, error: '响应中没有有效的文本内容' };
    }
    return { ok: true, kind: 'text', content, latencyMs };
  }

  private async testTextResponses(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string
  ): Promise<TestModelResult> {
    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/responses`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify({
        model: modelId,
        input: prompt
      })
    }, 'text-responses');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, 'text-responses');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string }> }>;
    };
    const content = data.output_text || data.output?.flatMap((item) => item.content || [])
      .map((item) => item.text)
      .filter((item): item is string => Boolean(item))
      .join('\n');
    if (typeof content !== 'string' || !content) {
      return { ok: false, error: '响应中没有有效的文本内容' };
    }
    return { ok: true, kind: 'text', content, latencyMs };
  }

  private async testVision(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath?: string
  ): Promise<TestModelResult> {
    if (!imagePath) return this.testTextChat(baseUrl, apiKey, modelId, prompt);
    const imageData = this.readImageData(imagePath);
    if (!imageData.ok) return { ok: false, error: imageData.error };
    const dataUrl = `data:${imageData.mimeType};base64,${imageData.b64}`;

    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify({
        model: modelId,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: dataUrl } }
            ]
          }
        ],
        stream: false
      })
    }, 'vision');

    // 部分 GPT-5 / 网关只支持 Responses API，/chat/completions 会返回 405。
    if (!res.ok && res.status === 405) {
      return this.testVisionResponses(baseUrl, apiKey, modelId, prompt, dataUrl);
    }
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, 'vision');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as { choices?: Array<{ message?: { content?: string } }> };
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content) {
      return { ok: false, error: '响应中没有有效的文本内容' };
    }
    return { ok: true, kind: 'text', content, latencyMs };
  }

  private async testVisionResponses(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    dataUrl: string
  ): Promise<TestModelResult> {
    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/responses`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify({
        model: modelId,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: prompt },
              { type: 'input_image', image_url: dataUrl }
            ]
          }
        ]
      })
    }, 'vision-responses');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, 'vision-responses');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string }> }>;
    };
    const content = data.output_text || data.output?.flatMap((item) => item.content || [])
      .map((item) => item.text)
      .filter((item): item is string => Boolean(item))
      .join('\n');
    if (typeof content !== 'string' || !content) {
      return { ok: false, error: '响应中没有有效的文本内容' };
    }
    return { ok: true, kind: 'text', content, latencyMs };
  }

  /* ---------------- 图片生成（文生图 / 图生图） ---------------- */
  private async testImageGeneration(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath?: string,
    opts?: ImageGenOptions
  ): Promise<TestModelResult> {
    // 有参考图 → /images/edits（图生图）；无图 → /images/generations（文生图）
    if (imagePath) {
      this.logger.info('AiService', '图片生成：检测到参考图，走图生图 /images/edits', { imagePath });
      return this.testImageEdit(baseUrl, apiKey, modelId, prompt, imagePath, opts);
    }
    this.logger.info('AiService', '图片生成：无参考图，走文生图 /images/generations');

    const body: Record<string, unknown> = {
      model: modelId,
      prompt,
      n: 1,
      response_format: 'b64_json'
    };
    const sizeOpt = this.resolveSize(opts);
    if (sizeOpt) body.size = sizeOpt;
    if (opts?.quality) body.quality = opts.quality;

    const startedAt = Date.now();
    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/images/generations`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify(body)
    }, 'gen');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, 'gen');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = data?.data?.[0];
    if (!item) return { ok: false, error: '响应中没有生成结果' };

    if (item.b64_json) {
      const buf = Buffer.from(item.b64_json, 'base64');
      return {
        ok: true,
        kind: 'image',
        content: item.b64_json,
        mimeType: 'image/png',
        savedPath: this.saveTestImage(buf, 'image/png'),
        latencyMs
      };
    }
    if (item.url) {
      return await this.downloadImage(item.url, latencyMs);
    }
    return { ok: false, error: '响应中未包含图片（b64_json 或 url）' };
  }

  /* ---------------- 图生图（multipart /images/edits） ---------------- */
  private async testImageEdit(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath?: string,
    opts?: ImageGenOptions
  ): Promise<TestModelResult> {
    if (!imagePath) return { ok: false, error: '图生图需要上传一张参考图' };
    if (!fs.existsSync(imagePath)) {
      return { ok: false, error: '参考图文件不存在' };
    }
    const buffer = fs.readFileSync(imagePath);
    const ext = imagePath.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const filename = ext === 'png' ? 'image.png' : 'image.jpg';

    // 诊断日志：明确打印实际读取的参考图路径、字节大小、magic bytes
    const magic = Array.from(buffer.subarray(0, 4))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ');
    this.logger.info('AiService', '图生图参考图已读取', {
      path: imagePath,
      bytes: buffer.byteLength,
      magicBytes: magic,
      mime
    });

    const form = new FormData();
    form.append('model', modelId);
    form.append('prompt', prompt);
    form.append('image', new Blob([buffer], { type: mime }), filename);
    form.append('response_format', 'b64_json');
    const sizeOpt = this.resolveSize(opts);
    if (sizeOpt) form.append('size', sizeOpt);
    if (opts?.quality) form.append('quality', opts.quality);

    const startedAt = Date.now();
    const { res, latencyMs } = await this.safeFetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form
    }, 'edit');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = await this.parseJsonSafely(res, 'edit');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const data = parsed.data as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = data?.data?.[0];
    if (!item) return { ok: false, error: '响应中没有生成结果' };

    if (item.b64_json) {
      const buf = Buffer.from(item.b64_json, 'base64');
      return {
        ok: true,
        kind: 'image',
        content: item.b64_json,
        mimeType: 'image/png',
        savedPath: this.saveTestImage(buf, 'image/png'),
        latencyMs
      };
    }
    if (item.url) {
      return await this.downloadImage(item.url, latencyMs);
    }
    return { ok: false, error: '响应中未包含图片（b64_json 或 url）' };
  }

  /** 由分辨率档位 + 比例计算 size；任一缺失返回 null（不传该字段） */
  private resolveSize(opts?: ImageGenOptions): string | null {
    if (!opts?.resolution || !opts?.aspectRatio) return null;
    return computeSize(opts.resolution, opts.aspectRatio);
  }

  /* ---------------- 工具方法 ---------------- */
  private openAiJsonHeaders(apiKey: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    };
  }

  private geminiJsonHeaders(apiKey: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    };
  }

  private normalizeProtocol(protocol: unknown): ProviderProtocol {
    return protocol === 'gemini' ? 'gemini' : 'openai';
  }

  /**
   * 规范化 OpenAI 兼容 baseUrl：
   * - 去掉首尾空白与结尾斜杠
   * - 若未包含 OpenAI 风格的版本段（/v1、/v2 …），自动补 /v1
   *   例：https://api.example.com → https://api.example.com/v1
   *       https://api.openai.com/v1  → 保持不变
   */
  private normalizeOpenAiBaseUrl(raw: string): string {
    let url = raw.trim().replace(/\/+$/, '');
    if (!url) return url;
    if (!/\/v\d+(\/|$)/i.test(url)) {
      url = `${url}/v1`;
    }
    return url;
  }

  /** Gemini 原生接口默认使用 v1beta；若已包含 /v1 或 /v1beta 则保持不变。 */
  private normalizeGeminiBaseUrl(raw: string): string {
    let url = raw.trim().replace(/\/+$/, '');
    if (!url) return url;
    if (!/\/v\d+(?:beta)?(\/|$)/i.test(url)) {
      url = `${url}/v1beta`;
    }
    return url;
  }

  private geminiGenerateContentUrl(baseUrl: string, modelId: string): string {
    const normalizedModel = modelId.trim().replace(/^models\//i, '');
    return `${baseUrl}/models/${encodeURIComponent(normalizedModel)}:generateContent`;
  }

  /**
   * 安全解析 JSON 响应。当 Provider 返回 HTML（如网关首页、错误页）时，
   * res.json() 会抛出 SyntaxError，这里统一捕获并转为友好的错误信息。
   */
  private async parseJsonSafely(res: Response, tag: string): Promise<{ ok: true; data: any } | { ok: false; error: string }> {
    const text = await res.text().catch(() => '');
    if (!text) return { ok: false, error: '响应体为空' };
    try {
      return { ok: true, data: JSON.parse(text) };
    } catch {
      // 很可能是 HTML（网关首页 / 错误页），给出可读片段
      const preview = text.replace(/\s+/g, ' ').slice(0, 200);
      return {
        ok: false,
        error: `响应不是合法 JSON（可能是 BaseUrl 错误或网关拦截）。预览：${preview}`
      };
    }
  }

  private async safeFetch(
    url: string,
    init: RequestInit,
    tag = 'TEST'
  ): Promise<{ res: Response; latencyMs: number }> {
    // 请求日志：方法、URL、headers（脱敏）、body 摘要
    const method = init.method || 'GET';
    const safeHeaders: Record<string, string> = {};
    const rawHeaders = (init.headers as Record<string, string>) || {};
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (/authorization/i.test(k)) {
        const val = String(v);
        // "Bearer sk-xxxx..." → "Bearer sk-x...xxxx"
        const token = val.replace(/^Bearer\s+/i, '');
        const masked = token.length > 8 ? `${token.slice(0, 4)}...${token.slice(-4)}` : '****';
        safeHeaders[k] = `Bearer ${masked}`;
      } else if (/api-key/i.test(k)) {
        const val = String(v);
        safeHeaders[k] = val.length > 8 ? `${val.slice(0, 4)}...${val.slice(-4)}` : '****';
      } else {
        safeHeaders[k] = v;
      }
    }

    let bodySummary = '<none>';
    if (init.body) {
      if (typeof init.body === 'string') {
        // JSON / 文本：原样打印，但截断过长的 base64 图片数据
        bodySummary = this.truncateBase64(init.body, 600);
      } else {
        // FormData / Blob 等：不展开内容，仅标注类型
        bodySummary = `[${init.body.constructor.name}]`;
      }
    }

    this.logger.info(`AiService:${tag}`, `→ ${method} ${url}`, {
      headers: safeHeaders,
      body: bodySummary
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    const startedAt = Date.now();
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      const latencyMs = Date.now() - startedAt;

      // 响应日志：状态码、耗时、响应体摘要。
      // 仅对「文本类、体积不大」的响应克隆读取摘要（错误 JSON、视觉文本结果等）；
      // 图片类响应（base64 内联，常达 1MB+）不再克隆读取——既省一倍内存，
      // 也避免在响应流尚未完全缓冲时 clone().text() 失败而被吞成占位日志。
      const respSummary = await this.summarizeResponse(res);
      const logLevel = res.ok ? 'info' : 'warn';
      this.logger.log(
        logLevel,
        `AiService:${tag}`,
        `← ${res.status} ${res.statusText} · ${latencyMs}ms`,
        respSummary
      );

      return { res, latencyMs };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const msg = err instanceof Error ? err.message : String(err);
      const cause = err instanceof Error && err.cause ? String(err.cause) : undefined;
      this.logger.error(`AiService:${tag}`, `✗ 请求失败 · ${latencyMs}ms · ${msg}`, {
        name: err instanceof Error ? err.name : undefined,
        cause
      });
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /** 截断超长 base64 串（避免日志被图片数据刷屏） */
  /**
   * 生成响应日志的 body 摘要。
   * - 图片 / 二进制类响应（content-type 含 image/octet-stream，或 content-length 很大）：
   *   不读 body，仅按长度给出占位，避免克隆大流失败被吞成「无法读取响应体」。
   * - 文本 / JSON 类响应：克隆一份读取并截断 base64，给出可读摘要。
   *   读取失败时把真实错误信息写进日志（而非笼统占位），便于定位。
   */
  private async summarizeResponse(res: Response): Promise<Record<string, string>> {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(res.headers.get('content-length') || '0');
    const looksBinary = /image|octet-stream/i.test(contentType) || contentLength > 200_000;
    if (looksBinary) {
      return { body: `<二进制响应 ${contentLength > 0 ? `${contentLength} bytes` : '未知大小'}，未读取>` };
    }
    let respSummary = '';
    try {
      const clone = res.clone();
      const text = await clone.text();
      respSummary = this.truncateBase64(text, 600);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      respSummary = `<读取响应体失败：${reason}>`;
    }
    return { body: respSummary };
  }

  private truncateBase64(text: string, max = 600): string {
    // 匹配长度超过 max 的连续 base64 段，替换为长度提示
    const replaced = text.replace(/[A-Za-z0-9+/]{64,}={0,2}/g, (m) => {
      if (m.length <= max) return m;
      return `<base64 ${m.length} chars>`;
    });
    if (replaced.length <= 800) return replaced;
    return `${replaced.slice(0, 800)}…<truncated ${replaced.length - 800} chars>`;
  }

  private async httpError(res: Response, latencyMs: number): Promise<TestModelResult> {
    const raw = await res.text().catch(() => '');

    // 优先解析 OpenAI 风格错误体：{ "error": { "message": "..." } }
    let message = '';
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { error?: { message?: string; code?: string } };
        const err = parsed?.error;
        if (err && typeof err.message === 'string' && err.message.trim()) {
          message = err.message.trim();
        }
      } catch {
        // 非 JSON：截取极短摘要（避免把 HTML / 长文本直接抛给用户）
        const preview = raw.replace(/\s+/g, ' ').trim();
        message = preview ? preview.slice(0, 120) : '';
      }
    }

    const reason = message || res.statusText || '请求失败';
    console.warn(`[AiService] HTTP ${res.status} 错误：${raw.slice(0, 500)}`);
    return {
      ok: false,
      error: reason
    };
  }

  private readImageData(
    imagePath: string
  ): { ok: true; b64: string; mimeType: string } | { ok: false; error: string } {
    if (!fs.existsSync(imagePath)) return { ok: false, error: '图片文件不存在' };
    const buf = fs.readFileSync(imagePath);
    if (buf.byteLength > 10 * 1024 * 1024) {
      return { ok: false, error: '图片大小不能超过 10MB' };
    }
    const b64 = buf.toString('base64');
    const ext = imagePath.toLowerCase();
    const mimeType = ext.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return { ok: true, b64, mimeType };
  }

  /** 下载远程图片到 outputs 目录，返回 base64 与落盘路径 */
  private async downloadImage(url: string, latencyMs: number): Promise<TestModelResult> {
    const { res: imgRes } = await this.safeFetch(url, { method: 'GET' }, 'download');
    if (!imgRes.ok) {
      return { ok: false, error: `下载生成图片失败：HTTP ${imgRes.status}` };
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const b64 = buf.toString('base64');
    const mime = imgRes.headers.get('content-type') || 'image/png';
    const savedPath = this.saveTestImage(buf, mime);
    return {
      ok: true,
      kind: 'image',
      content: b64,
      mimeType: mime,
      savedPath,
      latencyMs
    };
  }

  /**
   * 把测试生成的图片落盘到测试图专用目录 ~/.portraitbase/data/test_outputs/
   * 与任务/证书照产物（outputs）隔离。文件名统一为 test_<时间戳>.<ext>。
   * 落盘失败返回 undefined（不影响结果展示）。
   */
  private saveTestImage(buf: Buffer, mimeType: string): string | undefined {
    try {
      const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? '.jpg' : '.png';
      return this.files.saveBuffer(
        this.files.getPaths().testOutputsDir,
        `test_${Date.now()}${ext}`,
        buf
      );
    } catch {
      return undefined;
    }
  }
}

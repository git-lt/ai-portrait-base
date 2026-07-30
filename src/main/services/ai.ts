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
      styleName: string;
      styleDescription: string;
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

/** 老照片修复分类标识（与 PhotoRestorationPage.createTask 的 category 保持一致） */
const PHOTO_RESTORATION_CATEGORY = 'workshop-photo-restoration';

/**
 * 老照片修复默认正面提示词。
 * 来自产品/设计要求，保持与前端 PhotoRestorationPage 选项语义一致：
 * 高保真修复，保留原始身份与构图，提升为专业摄影级 4K 画质。
 */
const PHOTO_RESTORATION_PROMPT =
  '修复并增强提供的图像，保留原始身份、面部结构、比例和构图，' +
  '高保真照片修复，超现实，自然皮肤纹理，精确细节，专业摄影外观，4K 输出，' +
  '锐利但自然的焦点，现代电影照明，微妙的体积照明，专业色彩分级，景深，HDR，' +
  '使用 Arri Alexa 拍摄，原始照片美学，杰作';

/**
 * 老照片修复默认负面提示词。
 * 显式排除改变身份、风格迁移、绘画/卡通化等偏离修复目标的结果。
 */
const PHOTO_RESTORATION_NEGATIVE_PROMPT =
  '创意重新诠释，风格改变，身份改变，面部重塑，夸张特征，卡通化，绘画，插图，' +
  '过度锐化，塑料皮肤，模糊，噪点，胶片颗粒，JPEG 伪影，扭曲，错误解剖，' +
  '过曝，低曝，褪色颜色';

/** resolution 档位 → 与证件照 3:4 比例适配的实际尺寸（{w}x{h}，长边对齐，偶数） */
function computeCertificateSize(resolution?: string): string {
  const longEdge = resolution === '4k' ? 4096 : resolution === '1k' ? 1024 : 2048;
  // 证件照为 3:4 竖图
  const width = Math.round((longEdge * 3) / 4);
  const height = longEdge;
  return `${width % 2 ? width + 1 : width}x${height % 2 ? height + 1 : height}`;
}

/* ---------------- 异步生图（沧元算力 OpenAI 兼容 async task）---------------- */
// 开关 key：与渲染进程 SettingsPage 的 ASYNC_GEN_SETTING_KEY 保持一致
const ASYNC_GEN_SETTING_KEY = 'async-image-generation';

/** 异步任务轮询：首次请求后等待时间（ms），逐步回退 */
const ASYNC_POLL_INITIAL_INTERVAL_MS = 2_000;
/** 异步任务轮询：最大间隔（ms） */
const ASYNC_POLL_MAX_INTERVAL_MS = 8_000;
/** 异步任务轮询：总超时（ms），默认 10 分钟 */
const ASYNC_POLL_TIMEOUT_MS = 10 * 60 * 1000;

/** 异步任务状态 */
type AsyncTaskStatus = 'queued' | 'in_progress' | 'completed' | 'failed' | 'unknown';

/** sleep 工具 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
      const { res, text } = await this.safeFetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` }
      }, 'provider-usage');
      const parsed = this.parseJsonSafely(text, 'provider-usage');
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

      // 老照片修复：使用专属正/负面提示词，不走证件照兜底。
      // 前端（PhotoRestorationPage）传入的 mode / repairModes / denoiseLevel / lightPortraitEnhancement
      // 暂不参与提示词拼装（避免未校准的语义干扰），仅作为参数快照保留在任务记录中。
      if (payload.category === PHOTO_RESTORATION_CATEGORY) {
        this.logger.info('AiService:photo-restoration', '开始老照片修复', {
          model: model.modelId,
          baseUrl,
          inputPath: payload.inputPath,
          prompt: PHOTO_RESTORATION_PROMPT.slice(0, 160),
          negativePrompt: PHOTO_RESTORATION_NEGATIVE_PROMPT.slice(0, 160),
          protocol
        });

        if (protocol === 'gemini') {
          return await this.generateImageWithGemini(
            baseUrl,
            model.apiKey.trim(),
            model.modelId,
            PHOTO_RESTORATION_PROMPT,
            payload.inputPath,
            payload.params?.resolution,
            payload.params?.quality as string | undefined,
            undefined,
            payload.params?.aspectRatio as string | undefined,
            PHOTO_RESTORATION_NEGATIVE_PROMPT
          );
        }

        return await this.editImageForGeneration(
          baseUrl,
          model.apiKey.trim(),
          model.modelId,
          PHOTO_RESTORATION_PROMPT,
          payload.inputPath,
          payload.params?.resolution,
          payload.params?.quality as string | undefined,
          undefined,
          payload.params?.aspectRatio as string | undefined,
          PHOTO_RESTORATION_NEGATIVE_PROMPT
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
    aspectRatio?: string,
    negativePrompt?: string
  ): Promise<GenerateResult> {
    // 异步生图（仅 OpenAI 协议）：开关开启时改为 async 提交 + 轮询，返回类型一致。
    // prefetchEnhance 也经由本方法，故预处理底片路径同样受开关控制。
    if (this.isAsyncGenEnabled()) {
      return this.editImageForGenerationAsync(
        baseUrl, apiKey, modelId, prompt, imagePath, resolution, quality, referenceImagePath, aspectRatio, negativePrompt
      );
    }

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
    // 负面提示词：OpenAI 官方 /images/edits 不识别此字段（会忽略），
    // 但多数 OpenAI 兼容的 SD 系后端会读取 negative_prompt。仅在非空时附带。
    if (negativePrompt && negativePrompt.trim()) {
      form.append('negative_prompt', negativePrompt.trim());
    }

    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form
    }, 'generate');
    if (!res.ok) return this.httpError(res, latencyMs) as Promise<GenerateResult>;

    const parsed = this.parseJsonSafely(text,'generate');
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

  /**
   * 异步图生图（任务驱动入口，OpenAI 兼容 async task）。
   * 与 editImageForGeneration 同签名、同返回类型（GenerateResult），支持参考图；
   * 在 editImageForGeneration 开头按开关分流到此。
   * 协议：multipart POST /images/edits，form 带 async=true → 返回 task_id → 轮询。
   * 兼容网关直接返回同步结果（含 b64_json/url）的情况。
   */
  private async editImageForGenerationAsync(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath: string,
    resolution?: string,
    quality?: string,
    referenceImagePath?: string,
    aspectRatio?: string,
    negativePrompt?: string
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
    form.append('async', 'true');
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
    if (negativePrompt && negativePrompt.trim()) {
      form.append('negative_prompt', negativePrompt.trim());
    }

    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form
    }, 'generate-async-submit');
    if (!res.ok) return this.httpError(res, latencyMs) as Promise<GenerateResult>;

    const parsed = this.parseJsonSafely(text,'generate-async-submit');
    if (!parsed.ok) return { ok: false, error: parsed.error };

    // 网关可能直接返回同步结果（含图片），优先处理，免去轮询
    const inline = this.extractInlineImage(parsed.data);
    if (inline?.b64) {
      return {
        ok: true,
        mimeType: 'image/png',
        width: 0,
        height: 0,
        buffer: Buffer.from(inline.b64, 'base64')
      };
    }
    if (inline?.url) {
      const downloaded = await this.downloadImage(inline.url, latencyMs);
      if (!downloaded.ok) return { ok: false, error: downloaded.error };
      return {
        ok: true,
        mimeType: downloaded.mimeType || 'image/png',
        width: 0,
        height: 0,
        buffer: Buffer.from(downloaded.content, 'base64')
      };
    }

    const taskId = this.extractTaskId(parsed.data);
    if (!taskId) return { ok: false, error: '异步提交成功，但响应未返回 task_id' };

    this.logger.info('AiService:generate-async', '异步图生图已提交，开始轮询', { taskId });
    const polled = await this.pollAsyncImageTask(baseUrl, apiKey, taskId, latencyMs, 'generate-async-poll');
    if (!polled.ok) return { ok: false, error: polled.error };
    // pollAsyncImageTask 返回 TestModelResult（content=base64），转成 GenerateResult（buffer）
    return {
      ok: true,
      mimeType: polled.mimeType || 'image/png',
      width: 0,
      height: 0,
      buffer: Buffer.from(polled.content, 'base64')
    };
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

  /** 读取「异步生图」开关（settings 表，值 '1' = 开启） */
  private isAsyncGenEnabled(): boolean {
    try {
      const row = this.db.raw().prepare(`SELECT value FROM settings WHERE key = ?`).get(ASYNC_GEN_SETTING_KEY) as { value?: string } | undefined;
      return row?.value === '1';
    } catch {
      return false;
    }
  }

  /* -------- 异步生图：响应解析与轮询（沧元算力 OpenAI 兼容 async task）-------- */

  /**
   * 从提交响应中提取 task_id。
   * 兼容多种形态：
   * - { "task_id": "xxx" }
   * - { "id": "xxx" }
   * - { "data": { "task_id": "xxx" } }
   * - OpenAI 同步响应被强制异步：含 data[0].b64_json/url（直接返回，无需轮询）
   */
  private extractTaskId(data: unknown): string | null {
    if (!data || typeof data !== 'object') return null;
    const obj = data as Record<string, unknown>;
    if (typeof obj.task_id === 'string' && obj.task_id) return obj.task_id;
    if (typeof obj.id === 'string' && obj.id) return obj.id;
    if (obj.data && typeof obj.data === 'object') {
      const inner = obj.data as Record<string, unknown>;
      if (typeof inner.task_id === 'string' && inner.task_id) return inner.task_id;
      if (typeof inner.id === 'string' && inner.id) return inner.id;
    }
    return null;
  }

  /**
   * 判断提交响应是否实际已是同步结果（含可直接取用的图片）。
   * 场景：网关收到 async 请求但因模型/配置原因走了同步，直接返回 b64_json / url。
   */
  private extractInlineImage(data: unknown): { b64?: string; url?: string } | null {
    const obj = data as { data?: Array<{ b64_json?: string; url?: string }> } | null;
    const item = obj?.data?.[0];
    if (!item) return null;
    if (item.b64_json) return { b64: item.b64_json };
    if (item.url) return { url: item.url };
    return null;
  }

  /** 把异步轮询返回的 status 字段归一化为内部状态 */
  private classifyAsyncStatus(data: unknown): AsyncTaskStatus {
    const obj = data as Record<string, unknown> | null;
    if (!obj) return 'unknown';
    const raw = String(obj.status ?? obj.state ?? '').toLowerCase().replace(/[-\s]/g, '_');
    if (!raw) return 'unknown';
    if (raw === 'completed' || raw === 'succeeded' || raw === 'success' || raw === 'done') return 'completed';
    if (raw === 'failed' || raw === 'error' || raw === 'canceled' || raw === 'cancelled') return 'failed';
    if (raw === 'in_progress' || raw === 'running' || raw === 'processing') return 'in_progress';
    if (raw === 'queued' || raw === 'pending' || raw === 'waiting') return 'queued';
    return 'unknown';
  }

  /** 从轮询/提交响应中提取可读错误信息（兼容 message / error.message / error 字符串） */
  private extractAsyncError(data: unknown): string {
    if (!data || typeof data !== 'object') return '';
    const obj = data as Record<string, unknown>;
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
    if (obj.error && typeof obj.error === 'object') {
      const err = obj.error as Record<string, unknown>;
      if (typeof err.message === 'string' && err.message.trim()) return err.message.trim();
    }
    return '';
  }

  /**
   * 轮询异步图片任务直到完成或超时。
   * - 轮询端点：GET {baseUrl}/images/generations/{taskId}
   * - completed：从 data[0].b64_json 取图，无则下载 data[0].url
   * - failed：返回错误
   * - 其余：按递增间隔继续
   * @param submitLatencyMs 提交请求已耗时（用于结果 latencyMs 累计）
   */
  private async pollAsyncImageTask(
    baseUrl: string,
    apiKey: string,
    taskId: string,
    submitLatencyMs: number,
    tag = 'async-poll'
  ): Promise<TestModelResult> {
    const pollUrl = `${baseUrl}/images/generations/${encodeURIComponent(taskId)}`;
    const deadline = Date.now() + ASYNC_POLL_TIMEOUT_MS;
    let interval = ASYNC_POLL_INITIAL_INTERVAL_MS;
    let pollLatency = 0;

    while (Date.now() < deadline) {
      await sleep(interval);
      const { res, text, latencyMs } = await this.safeFetch(pollUrl, {
        method: 'GET',
        headers: this.openAiJsonHeaders(apiKey)
      }, tag);
      pollLatency += latencyMs;
      if (!res.ok) {
        // 临时错误（5xx / 429）继续等；4xx 直接失败
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          const httpErr = await this.httpError(res, latencyMs);
          return httpErr;
        }
        interval = Math.min(interval * 2, ASYNC_POLL_MAX_INTERVAL_MS);
        continue;
      }
      const parsed = this.parseJsonSafely(text, tag);
      if (!parsed.ok) {
        interval = Math.min(interval * 2, ASYNC_POLL_MAX_INTERVAL_MS);
        continue;
      }

      const status = this.classifyAsyncStatus(parsed.data);
      this.logger.info(`AiService:${tag}`, `轮询任务 ${taskId} · status=${status}`, { interval, elapsedMs: pollLatency });

      if (status === 'failed') {
        const reason = this.extractAsyncError(parsed.data) || '异步生图任务失败';
        return { ok: false, error: reason };
      }
      if (status === 'completed') {
        const inline = this.extractInlineImage(parsed.data);
        if (inline?.b64) {
          const buf = Buffer.from(inline.b64, 'base64');
          return {
            ok: true,
            kind: 'image',
            content: inline.b64,
            mimeType: 'image/png',
            savedPath: this.saveTestImage(buf, 'image/png'),
            latencyMs: submitLatencyMs + pollLatency
          };
        }
        if (inline?.url) {
          const downloaded = await this.downloadImage(inline.url, submitLatencyMs + pollLatency);
          return downloaded;
        }
        // 声称完成但无图：失败
        return { ok: false, error: '异步任务已完成，但响应中未包含图片' };
      }
      // queued / in_progress / unknown：继续轮询，逐步回退间隔
      interval = Math.min(interval * 2, ASYNC_POLL_MAX_INTERVAL_MS);
    }
    return { ok: false, error: '异步生图超时，请稍后重试或关闭异步生图开关' };
  }

  async extractStyle(imagePath: string, mode: StyleExtractionMode): Promise<StyleExtractionResult> {
    const model = this.getDefaultModel('image-recognition');
    if (!model) return { ok: false, error: '请先在设置中配置并启用默认文本模型' };
    if (!this.isUploadImagePath(imagePath)) return { ok: false, error: '图片路径不在允许范围内' };

    const prompt = mode === 'reconstruct'
      ? [
          '分析用户上传图片，并生成尽可能还原原图主体、场景、构图、光线、色调和视觉风格的风格描述。',
          '风格描述参考 GPT Image 2 生成的风格提示词格式：使用一段可直接用于图片生成的自然语言，覆盖主体、场景、构图、镜头、光线、色调、材质、氛围和画质。',
          '只描述图片可见信息，不推断人物身份、地域、职业等不可见属性。',
          'styleName、styleDescription 和 useCases 必须全部使用中文输出。',
          'styleName 必须是可直接作为模板名称的简短风格名称，不要使用完整句子、解释或具体主体名称。',
          'useCases 必须包含 3 至 5 个适合标签展示的简短适用场景词，不要使用完整句子、解释或长描述。',
          '不要拆分正向提示词或反向提示词。',
          '只返回 JSON，不要 Markdown。',
          'JSON 格式：{"styleName":"简短中文风格名称","styleDescription":"string","useCases":["简短中文标签"]}'
        ].join('\n')
      : [
          '分析用户上传图片，并生成可迁移到其他题材的视觉风格描述。',
          '风格描述参考 GPT Image 2 生成的风格提示词格式：使用一段可直接用于图片生成的自然语言，覆盖画风、色彩、光影、镜头感、构图、材质、氛围与画质。',
          '必须弱化或移除具体人物、物体、品牌、地点和情节，只保留可迁移的视觉风格。',
          'styleName、styleDescription 和 useCases 必须全部使用中文输出。',
          'styleName 必须是可直接作为模板名称的简短风格名称，不要使用完整句子、解释或具体主体名称。',
          'useCases 必须包含 3 至 5 个适合标签展示的简短适用场景词，不要使用完整句子、解释或长描述。',
          '不要拆分正向提示词或反向提示词。',
          '只返回 JSON，不要 Markdown。',
          'JSON 格式：{"styleName":"简短中文风格名称","styleDescription":"string","useCases":["简短中文标签"]}'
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
    if (!value || typeof value.styleName !== 'string' || typeof value.styleDescription !== 'string') {
      return { ok: false, error: '模型未返回可识别的结构化风格结果，请重试' };
    }
    const useCases = this.normalizeStringList(value.useCases);
    const styleName = value.styleName.trim();
    const styleDescription = value.styleDescription.trim();
    const normalizedUseCases = useCases ? Array.from(new Set(useCases)).slice(0, 5) : [];
    const containsChinese = (text: string) => /[\u3400-\u9fff]/.test(text);
    if (!styleName || !styleDescription || normalizedUseCases.length < 3 || !containsChinese(styleName) || !containsChinese(styleDescription) || normalizedUseCases.some((item) => !containsChinese(item))) {
      return { ok: false, error: '模型返回的风格结果字段不完整，请重试' };
    }
    return { ok: true, data: { styleName, styleDescription, useCases: normalizedUseCases } };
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

    const { res, text, latencyMs } = await this.safeFetch(this.geminiGenerateContentUrl(baseUrl, modelId), {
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

    const parsed = this.parseJsonSafely(text,imagePath ? 'gemini-vision' : 'gemini-text');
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
    aspectRatio?: string,
    negativePrompt?: string
  ): Promise<GenerateResult> {
    const result = await this.requestGeminiImage(baseUrl, apiKey, modelId, prompt, {
      imagePath,
      referenceImagePath,
      resolution,
      quality,
      aspectRatio,
      negativePrompt,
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
      negativePrompt?: string;
      tag: string;
    }
  ): Promise<{ ok: true; buffer: Buffer; mimeType: string; latencyMs: number } | { ok: false; error: string }> {
    const parts: GeminiPart[] = [{
      text: this.buildGeminiImagePrompt(
        prompt,
        opts.resolution,
        opts.quality,
        opts.aspectRatio,
        opts.negativePrompt
      )
    }];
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

    const { res, text, latencyMs } = await this.safeFetch(this.geminiGenerateContentUrl(baseUrl, modelId), {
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

    const parsed = this.parseJsonSafely(text,opts.tag);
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

  private buildGeminiImagePrompt(
    prompt: string,
    resolution?: string,
    quality?: string,
    aspectRatio?: string,
    negativePrompt?: string
  ): string {
    const constraints: string[] = [];
    if (aspectRatio) constraints.push(`输出图片比例为 ${aspectRatio}`);
    if (resolution) {
      const longEdge = resolution === '4k' ? 4096 : resolution === '1k' ? 1024 : 2048;
      constraints.push(`长边约 ${longEdge}px`);
    }
    if (quality) constraints.push(`质量档位：${quality}`);
    // Gemini 原生 generateContent 无独立 negative_prompt 字段，作为约束拼进文本。
    if (negativePrompt && negativePrompt.trim()) {
      constraints.push(`避免出现：${negativePrompt.trim()}`);
    }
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

  /**
   * 从 /chat/completions 响应里提取文本内容。
   * 优先 message.content；为空时回退 message.reasoning_content（GPT-5 / o-series 等推理模型
   * 会把输出放进 reasoning_content，content 可能为空字符串或缺失）。
   * 还会处理 content 为多段结构（[{type:'text',text}]）的网关。
   */
  private extractChatContent(data: unknown): string | null {
    const message = (data as { choices?: Array<{ message?: Record<string, unknown> }> })?.choices?.[0]?.message;
    if (!message) return null;
    const pick = (value: unknown): string | null => {
      if (typeof value === 'string') return value;
      if (Array.isArray(value)) {
        const joined = value
          .map((part) => (part && typeof part === 'object' && 'text' in part ? String((part as { text?: unknown }).text ?? '') : ''))
          .filter(Boolean)
          .join('\n');
        return joined || null;
      }
      return null;
    };
    return pick(message.content) ?? pick(message.reasoning_content) ?? null;
  }

  private async testTextChat(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string
  ): Promise<TestModelResult> {
    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/chat/completions`, {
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

    const parsed = this.parseJsonSafely(text,'text-chat');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const content = this.extractChatContent(parsed.data);
    if (!content) {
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
    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/responses`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify({
        model: modelId,
        input: prompt
      })
    }, 'text-responses');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = this.parseJsonSafely(text,'text-responses');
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

    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/chat/completions`, {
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

    const parsed = this.parseJsonSafely(text,'vision');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const content = this.extractChatContent(parsed.data);
    if (!content) {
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
    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/responses`, {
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

    const parsed = this.parseJsonSafely(text,'vision-responses');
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

  /* ---------------- 异步图片生成（OpenAI 兼容 async task，仅 OpenAI 协议） ---------------- */

  /**
   * 异步文生图：POST /images/generations，body 带 async:true → 返回 task_id → 轮询。
   * 兼容网关直接返回同步结果（含 b64_json/url）的情况。
   */
  private async testImageGenerationAsync(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    opts?: ImageGenOptions
  ): Promise<TestModelResult> {
    const body: Record<string, unknown> = {
      model: modelId,
      prompt,
      n: 1,
      response_format: 'b64_json',
      async: true
    };
    const sizeOpt = this.resolveSize(opts);
    if (sizeOpt) body.size = sizeOpt;
    if (opts?.quality) body.quality = opts.quality;

    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/images/generations`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify(body)
    }, 'async-gen-submit');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = this.parseJsonSafely(text,'async-gen-submit');
    if (!parsed.ok) return { ok: false, error: parsed.error };

    // 网关可能直接返回同步结果（含图片），优先处理，免去轮询
    const inline = this.extractInlineImage(parsed.data);
    if (inline?.b64) {
      const buf = Buffer.from(inline.b64, 'base64');
      return {
        ok: true,
        kind: 'image',
        content: inline.b64,
        mimeType: 'image/png',
        savedPath: this.saveTestImage(buf, 'image/png'),
        latencyMs
      };
    }
    if (inline?.url) return await this.downloadImage(inline.url, latencyMs);

    const taskId = this.extractTaskId(parsed.data);
    if (!taskId) return { ok: false, error: '异步提交成功，但响应未返回 task_id' };

    this.logger.info('AiService:async-gen', '异步文生图已提交，开始轮询', { taskId });
    return this.pollAsyncImageTask(baseUrl, apiKey, taskId, latencyMs, 'async-gen-poll');
  }

  /**
   * 异步图生图：multipart POST /images/edits，form 带 async=true → 返回 task_id → 轮询。
   * 兼容网关直接返回同步结果（含 b64_json/url）的情况。
   */
  private async testImageEditAsync(
    baseUrl: string,
    apiKey: string,
    modelId: string,
    prompt: string,
    imagePath: string,
    opts?: ImageGenOptions
  ): Promise<TestModelResult> {
    if (!fs.existsSync(imagePath)) return { ok: false, error: '参考图文件不存在' };
    const buffer = fs.readFileSync(imagePath);
    const ext = imagePath.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const filename = ext === 'png' ? 'image.png' : 'image.jpg';

    const form = new FormData();
    form.append('model', modelId);
    form.append('prompt', prompt);
    form.append('image', new Blob([buffer], { type: mime }), filename);
    form.append('response_format', 'b64_json');
    form.append('async', 'true');
    const sizeOpt = this.resolveSize(opts);
    if (sizeOpt) form.append('size', sizeOpt);
    if (opts?.quality) form.append('quality', opts.quality);

    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form
    }, 'async-edit-submit');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = this.parseJsonSafely(text,'async-edit-submit');
    if (!parsed.ok) return { ok: false, error: parsed.error };

    const inline = this.extractInlineImage(parsed.data);
    if (inline?.b64) {
      const buf = Buffer.from(inline.b64, 'base64');
      return {
        ok: true,
        kind: 'image',
        content: inline.b64,
        mimeType: 'image/png',
        savedPath: this.saveTestImage(buf, 'image/png'),
        latencyMs
      };
    }
    if (inline?.url) return await this.downloadImage(inline.url, latencyMs);

    const taskId = this.extractTaskId(parsed.data);
    if (!taskId) return { ok: false, error: '异步提交成功，但响应未返回 task_id' };

    this.logger.info('AiService:async-edit', '异步图生图已提交，开始轮询', { taskId });
    return this.pollAsyncImageTask(baseUrl, apiKey, taskId, latencyMs, 'async-edit-poll');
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
    // 异步生图（仅 OpenAI 协议；本方法只在 openai 分支被 testModel 调用）：
    // 开关开启时改为 async 提交 + 轮询，最终封装为与同步一致的 TestModelResult。
    if (this.isAsyncGenEnabled()) {
      if (imagePath) {
        this.logger.info('AiService', '异步生图：检测到参考图，走异步图生图 /images/edits', { imagePath });
        return this.testImageEditAsync(baseUrl, apiKey, modelId, prompt, imagePath, opts);
      }
      this.logger.info('AiService', '异步生图：无参考图，走异步文生图 /images/generations');
      return this.testImageGenerationAsync(baseUrl, apiKey, modelId, prompt, opts);
    }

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
    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/images/generations`, {
      method: 'POST',
      headers: this.openAiJsonHeaders(apiKey),
      body: JSON.stringify(body)
    }, 'gen');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = this.parseJsonSafely(text,'gen');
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
    const { res, text, latencyMs } = await this.safeFetch(`${baseUrl}/images/edits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form
    }, 'edit');
    if (!res.ok) return this.httpError(res, latencyMs);

    const parsed = this.parseJsonSafely(text,'edit');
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
   * 安全解析 JSON 响应（复用 safeFetch 已读取的 text，不再访问响应流）。
   * 当 Provider 返回 HTML（如网关首页、错误页）时，
   * res.json() 会抛出 SyntaxError，这里统一捕获并转为友好的错误信息。
   */
  private parseJsonSafely(text: string, tag: string): { ok: true; data: any } | { ok: false; error: string } {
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

  /**
   * 统一的安全 fetch：含日志、脱敏、120s 超时。
   * 关键改进：fetch resolve 只代表响应头到达，body 仍在传输。
   * 这里统一读取一次完整 body，供 summarizeResponse（日志摘要）与 parseJsonSafely（JSON 解析）复用，
   * 避免对大响应体（如 5MB base64 生图结果）重复读取。
   *
   * @param binary  为 true 时读取 arrayBuffer（用于二进制图片下载），返回 buffer 而非 text；
   *                此时 text 为空字符串，调用方不应再 parseJsonSafely。
   */
  private async safeFetch(
    url: string,
    init: RequestInit,
    tag = 'TEST',
    binary = false
  ): Promise<{ res: Response; text: string; buffer: Buffer | null; latencyMs: number }> {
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

      // 统一只读一次 body；二进制场景读 arrayBuffer，否则读 text
      const bodyStartedAt = Date.now();
      let text = '';
      let buffer: Buffer | null = null;
      if (binary) {
        buffer = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
      } else {
        text = await res.text().catch(() => '');
      }
      const bodyMs = Date.now() - bodyStartedAt;
      const sizeHint = binary ? `${buffer ? buffer.byteLength : 0} bytes` : `${text.length} chars`;

      const respSummary = binary
        ? { body: `<二进制响应 ${sizeHint}，未读取>` }
        : this.summarizeResponse(res, text);
      const logLevel = res.ok ? 'info' : 'warn';
      this.logger.log(
        logLevel,
        `AiService:${tag}`,
        `← ${res.status} ${res.statusText} · ${latencyMs}ms（body ${bodyMs}ms · ${sizeHint}）`,
        respSummary
      );

      return { res, text, buffer, latencyMs };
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
   * 生成响应日志的 body 摘要（复用 safeFetch 已读取的 text，不再重复读取响应流）。
   * - 图片 / 二进制类响应（content-type 含 image/octet-stream，或 body 很大）：
   *   仅按长度给出占位，避免日志被大 base64 刷屏。
   * - 文本 / JSON 类响应：截断 base64 后给出可读摘要。
   */
  private summarizeResponse(res: Response, text: string): Record<string, string> {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(res.headers.get('content-length') || '0');
    const looksBinary = /image|octet-stream/i.test(contentType) || contentLength > 200_000;
    if (looksBinary) {
      return { body: `<二进制响应 ${contentLength > 0 ? `${contentLength} bytes` : `${text.length} chars`}，未读取>` };
    }
    return { body: this.truncateBase64(text, 600) };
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
    const { res: imgRes, buffer } = await this.safeFetch(url, { method: 'GET' }, 'download', true);
    if (!imgRes.ok) {
      return { ok: false, error: `下载生成图片失败：HTTP ${imgRes.status}` };
    }
    const buf = buffer ?? Buffer.alloc(0);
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

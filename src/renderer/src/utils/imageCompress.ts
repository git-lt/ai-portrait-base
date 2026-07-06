/**
 * 图片上传校验与压缩工具（渲染进程）。
 *
 * 流程：校验原始文件（大小 ≤ 10MB、格式为 JPG/PNG）→
 *      压缩到最长边 512px 的 JPEG（质量从 0.85 递减到 0.6，直到 ≤ 3MB）。
 *
 * 主进程会对最终落盘的字节再做一次大小与 magic bytes 校验，这里只负责快速反馈。
 */

/** 原始文件大小上限：10MB */
export const MAX_ORIGINAL_BYTES = 10 * 1024 * 1024;
/** 压缩后目标大小上限：3MB */
export const MAX_COMPRESSED_BYTES = 3 * 1024 * 1024;
/** 压缩后最长边目标像素 */
export const TARGET_LONGEST_EDGE = 512;

export type ImageFormat = 'jpeg' | 'png';

export type ValidateOk = { ok: true; format: ImageFormat };
export type ValidateErr = { ok: false; error: string };
export type ValidateResult = ValidateOk | ValidateErr;

export type CompressOk = {
  ok: true;
  bytes: Uint8Array;
  /** 压缩后宽 */
  width: number;
  /** 压缩后高 */
  height: number;
  /** 压缩后字节数 */
  size: number;
  /** 最终采用的质量档位 */
  quality: number;
  /** 原始宽 */
  originalWidth: number;
  /** 原始高 */
  originalHeight: number;
  /** 原始字节数 */
  originalSize: number;
};
export type CompressErr = { ok: false; error: string };
export type CompressResult = CompressOk | CompressErr;

// magic bytes
const JPEG_MAGIC = [0xff, 0xd8, 0xff]; // FF D8 FF
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]; // ‰PNG....

function bytesEqual(head: Uint8Array, magic: number[]): boolean {
  if (head.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (head[i] !== magic[i]) return false;
  }
  return true;
}

/** 读取文件前 N 个字节 */
async function readHead(file: File, n: number): Promise<Uint8Array> {
  const slice = file.slice(0, n);
  const buf = await slice.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * 校验图片：大小 ≤ 10MB 且为 JPG/PNG（MIME + magic bytes）。
 */
export async function validateImage(file: File): Promise<ValidateResult> {
  if (file.size > MAX_ORIGINAL_BYTES) {
    return { ok: false, error: '图片大小不能超过 10MB' };
  }

  const mime = file.type;
  const head = await readHead(file, 8);

  if (mime === 'image/jpeg' || bytesEqual(head, JPEG_MAGIC)) {
    if (mime !== '' && mime !== 'image/jpeg') {
      return { ok: false, error: '仅支持 JPG / PNG 格式' };
    }
    if (!bytesEqual(head, JPEG_MAGIC)) {
      return { ok: false, error: '仅支持 JPG / PNG 格式' };
    }
    return { ok: true, format: 'jpeg' };
  }

  if (mime === 'image/png' || bytesEqual(head, PNG_MAGIC)) {
    if (mime !== '' && mime !== 'image/png') {
      return { ok: false, error: '仅支持 JPG / PNG 格式' };
    }
    if (!bytesEqual(head, PNG_MAGIC)) {
      return { ok: false, error: '仅支持 JPG / PNG 格式' };
    }
    return { ok: true, format: 'png' };
  }

  return { ok: false, error: '仅支持 JPG / PNG 格式' };
}

/** 计算缩放后尺寸（保持宽高比，最长边 = target） */
function scaleDown(
  w: number,
  h: number,
  target: number
): { width: number; height: number } {
  if (w <= target && h <= target) return { width: w, height: h };
  const longest = Math.max(w, h);
  const ratio = target / longest;
  return {
    width: Math.round(w * ratio),
    height: Math.round(h * ratio)
  };
}

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
} {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    return { canvas, ctx };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  return { canvas, ctx };
}

async function canvasToBytes(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  quality: number
): Promise<Blob> {
  if (canvas instanceof OffscreenCanvas) {
    return await canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  return new Promise((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('压缩失败'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * 压缩图片：最长边 512px、JPEG 输出、质量从 0.85 递减到 0.6 直至 ≤ 3MB。
 * 若到达质量下限仍未达标，则接受下限结果（继续上传，调用方可知晓实际尺寸）。
 */
export async function compressImage(file: File): Promise<CompressResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, error: '无法解析图片，请确认文件未损坏' };
  }

  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;
  const { width, height } = scaleDown(
    bitmap.width,
    bitmap.height,
    TARGET_LONGEST_EDGE
  );

  const { canvas, ctx } = createCanvas(width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const qualities = [0.85, 0.8, 0.75, 0.7, 0.65, 0.6];
  let lastBlob: Blob | null = null;
  let lastQuality = 0.6;

  for (const q of qualities) {
    const blob = await canvasToBytes(canvas, q);
    lastBlob = blob;
    lastQuality = q;
    if (blob.size <= MAX_COMPRESSED_BYTES) break;
  }

  if (!lastBlob) {
    return { ok: false, error: '压缩失败' };
  }

  const buf = await lastBlob.arrayBuffer();
  return {
    ok: true,
    bytes: new Uint8Array(buf),
    width,
    height,
    size: lastBlob.size,
    quality: lastQuality,
    originalWidth,
    originalHeight,
    originalSize: file.size
  };
}

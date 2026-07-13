export const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/webp';
export const IMAGE_FORMAT_LABEL = 'JPG / PNG / WebP';

function extensionFromMime(mimeType: string): string {
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'image/webp') return 'webp';
  return 'png';
}

export function isEditablePasteTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function getImageFileFromPaste(event: ClipboardEvent): File | null {
  const file = Array.from(event.clipboardData?.items ?? [])
    .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
    ?.getAsFile();

  if (!file) return null;
  if (file.name) return file;

  return new File(
    [file],
    `clipboard-${Date.now()}.${extensionFromMime(file.type)}`,
    { type: file.type || 'image/png', lastModified: Date.now() }
  );
}

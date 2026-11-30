import { MAX_COVER_DATA_URI_LENGTH, fitWithin, validateCoverDataUri } from '../domain/covers/cover';
import { createError } from '../domain/errors';
import { err } from '../domain/result';
import type { Result } from '../domain/result';

/** A decoded image (an ImageBitmap in the browser). */
export interface DecodedImage {
  readonly width: number;
  readonly height: number;
  /** Frees the decoded pixels. */
  close(): void;
}

export interface CanvasLike {
  /** Fills the whole canvas (used so transparent images get a white background in the JPEG). */
  fill(color: string): void;
  drawImage(image: DecodedImage, width: number, height: number): void;
  toDataUrl(type: 'image/jpeg', quality: number): string;
}

/** The browser APIs used for resizing, injectable so the logic can be tested without a canvas. */
export interface ImageEnv {
  decode(blob: Blob): Promise<DecodedImage>;
  createCanvas(width: number, height: number): CanvasLike;
}

export interface ResizeOptions {
  /** Longest edge of the stored image in pixels (pwa.covers.maxEdgePx). */
  maxEdgePx: number;
  /** JPEG quality 0..1 (pwa.covers.jpegQuality). */
  jpegQuality: number;
}

/** Files above this size are refused before they are decoded (a phone photo is 2-8 MB). */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const QUALITY_STEP = 0.2;
const MIN_QUALITY = 0.3;

/**
 * Scales an image file down to a small JPEG data URI that can be stored in IndexedDB and embedded in a backup.
 * The quality is lowered step by step while the result is still above the size limit. Decoding errors (not an
 * image, damaged file) and oversized results are typed errors, never exceptions.
 */
export async function resizeToCoverDataUri(
  blob: Blob,
  env: ImageEnv,
  options: ResizeOptions,
): Promise<Result<string>> {
  if (!blob.type.startsWith('image/')) {
    return err(
      createError('ERR_MEDIA_CODEC_UNSUPPORTED', `not an image: ${blob.type || 'unknown type'}`),
    );
  }
  if (blob.size > MAX_SOURCE_BYTES) {
    return err(createError('ERR_CONFIG_VALUE_OUT_OF_RANGE', 'image file is larger than 25 MB'));
  }
  let image: DecodedImage;
  try {
    image = await env.decode(blob);
  } catch (error) {
    return err(
      createError(
        'ERR_MEDIA_CODEC_UNSUPPORTED',
        error instanceof Error ? error.message : 'image could not be decoded',
      ),
    );
  }
  try {
    const { width, height } = fitWithin(image.width, image.height, options.maxEdgePx);
    const canvas = env.createCanvas(width, height);
    canvas.fill('#ffffff');
    canvas.drawImage(image, width, height);
    for (
      let quality = options.jpegQuality;
      quality >= MIN_QUALITY - 1e-9;
      quality -= QUALITY_STEP
    ) {
      const dataUri = canvas.toDataUrl('image/jpeg', Math.max(MIN_QUALITY, quality));
      if (dataUri.length <= MAX_COVER_DATA_URI_LENGTH) return validateCoverDataUri(dataUri);
    }
    return err(
      createError('ERR_CONFIG_VALUE_OUT_OF_RANGE', 'image is still too large after compression'),
    );
  } finally {
    image.close();
  }
}

/** The real implementation on top of createImageBitmap and a canvas element. */
export function createBrowserImageEnv(doc: Document = document): ImageEnv {
  return {
    decode: async (blob) => {
      const bitmap = await createImageBitmap(blob);
      return {
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
        bitmap,
      } as DecodedImage;
    },
    createCanvas: (width, height) => {
      const canvas = doc.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (context === null) throw new Error('2D canvas is not available');
      return {
        fill: (color) => {
          context.fillStyle = color;
          context.fillRect(0, 0, width, height);
        },
        drawImage: (image, w, h) => {
          context.drawImage((image as unknown as { bitmap: ImageBitmap }).bitmap, 0, 0, w, h);
        },
        toDataUrl: (type, quality) => canvas.toDataURL(type, quality),
      };
    },
  };
}

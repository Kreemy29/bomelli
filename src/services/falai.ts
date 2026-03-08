import { fal } from '@fal-ai/client';
import type { ImageFormat } from '../types';

export function configureFal(apiKey: string) {
  fal.config({ credentials: apiKey });
}

const ASPECT_RATIOS: Record<ImageFormat, string> = {
  '1:1': '1:1',
  '9:16': '9:16',
  '16:9': '16:9',
  '4:3': '4:3',
};

// ── Image Generation (Nano Banana Pro) ───────────────────────────────

export interface FalImageResult {
  images: { url: string; content_type: string }[];
}

export async function generateImage(
  prompt: string,
  format: ImageFormat,
  onStatus?: (status: string) => void,
): Promise<FalImageResult> {
  const result = await fal.subscribe('fal-ai/nano-banana-pro', {
    input: {
      prompt,
      aspect_ratio: ASPECT_RATIOS[format],
      num_images: 1,
      output_format: 'png',
      safety_tolerance: '5',
      resolution: '1K',
    },
    logs: true,
    onQueueUpdate: (update) => {
      onStatus?.(update.status === 'IN_PROGRESS' ? 'Generating...' : update.status);
    },
  });

  return result.data as FalImageResult;
}

// ── Text-to-Video (Kling 2.6 Pro) ───────────────────────────────────

export interface FalVideoResult {
  video: { url: string; content_type: string };
}

export async function generateVideo(
  prompt: string,
  duration: '5' | '10',
  aspectRatio: string,
  onStatus?: (status: string) => void,
): Promise<FalVideoResult> {
  const result = await fal.subscribe('fal-ai/kling-video/v2.6/pro/text-to-video', {
    input: {
      prompt,
      duration,
      aspect_ratio: aspectRatio,
      negative_prompt: 'blur, distort, and low quality',
      cfg_scale: 0.5,
      generate_audio: true,
    },
    logs: true,
    onQueueUpdate: (update) => {
      onStatus?.(update.status === 'IN_PROGRESS' ? 'Rendering video...' : update.status);
    },
  });

  return result.data as FalVideoResult;
}

// ── Image-to-Video (Kling 2.6 Pro) ──────────────────────────────────

export async function imageToVideo(
  imageUrl: string,
  prompt: string,
  duration: '5' | '10',
  onStatus?: (status: string) => void,
): Promise<FalVideoResult> {
  const result = await fal.subscribe('fal-ai/kling-video/v2.6/pro/image-to-video', {
    input: {
      image_url: imageUrl,
      prompt,
      duration,
      negative_prompt: 'blur, distort, and low quality',
      cfg_scale: 0.5,
    },
    logs: true,
    onQueueUpdate: (update) => {
      onStatus?.(update.status === 'IN_PROGRESS' ? 'Animating image...' : update.status);
    },
  });

  return result.data as FalVideoResult;
}

// ── Upload image to fal storage ──────────────────────────────────────

export async function uploadImage(file: File): Promise<string> {
  const url = await fal.storage.upload(file);
  return url;
}

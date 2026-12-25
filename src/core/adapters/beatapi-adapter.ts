import { z } from 'zod';

import { getBeatCanvasProviderServerConfig } from '@/core/beatcanvas/providers/provider-config';
import {
  getBeatApiImageReferenceLimit,
  getBeatApiVideoReferenceContract,
} from '@/core/effects/beatapi-model-contract';
import { ensureMotionControlInputUrls } from '@/core/effects/beatapi-input-upload';
import {
  isOfficialBeatApiMediaUrl,
  isPublicHttpMediaUrl,
} from '@/core/effects/beatapi-media-url';
import { VIDEO_ANALYSIS_DEFAULT_OUTPUT_TOKENS } from '@/core/effects/video-analysis';
import { getConfig } from '@/modules/config/service';
import { BaseAdapter, type GenerationResult } from './base-adapter';

const IMAGE_MODELS = new Set([
  'nano-banana',
  'nano-banana-2',
  'nano-banana-2.1',
  'nano-banana-2-lite',
  'nano-banana-pro',
  'gpt-image-2',
  'gpt-image-2.5-flare',
  'gpt-image-2.5-sunburst',
  'seedream-5-pro',
  'seedream-5-lite',
  'qwen-image-2.1',
  'grok-imagine-image-2.0',
]);

const VIDEO_MODELS = new Set([
  'minimax-h3',
  'minimax-h3-fast',
  'minimax-h3-normal',
  'kling-v4',
  'kling-v4-flash',
  'kling-v4.5-preview',
  'seedance-2',
  'seedance-2-beta',
  'seedance-2-fast',
  'seedance-2-fast-beta',
  'seedance-2-mini',
  'veo-3.1',
  'gemini-omni-1.1-flash',
  'gemini-omni-1.2-flash',
  'seedance-2.5',
  'seedance-2.5-beta',
  'seedance-2.5-flash',
  'seedance-2.5-flash-beta',
  'seedance-2.6',
  'seedance-2.6-beta',
  'seedance-2.6-flash',
  'seedance-2.6-flash-beta',
  'kling-3',
  'kling-2.6-motion-control',
  'kling-3-motion-control',
  'grok-imagine-video-1.5',
  'wan-3.0',
  'wan-3.0-prime',
  'happywan',
  'happywan-prime',
  'happywan-beta',
  'happyhorse-1.0',
  'happyhorse-1.1',
  'minimax-h3-max',
  'minimax-h3-max-turbo',
  'magi-2',
  'pixverse-v7',
  'muse-video-2',
]);

const SEEDANCE_OFFICIAL_MODELS = new Set([
  'seedance-2',
  'seedance-2-fast',
  'seedance-2-mini',
  'seedance-2.5',
  'seedance-2.5-flash',
  'seedance-2.6',
  'seedance-2.6-flash',
]);

const SEEDANCE_BETA_MODELS = new Set([
  'seedance-2-beta',
  'seedance-2-fast-beta',
  'seedance-2.5-beta',
  'seedance-2.5-flash-beta',
  'seedance-2.6-beta',
  'seedance-2.6-flash-beta',
]);

const HAPPYWAN_OFFICIAL_MODELS = new Set(['happywan', 'happywan-prime']);
const GEMINI_OMNI_MODELS = new Set([
  'gemini-omni-1.1-flash',
  'gemini-omni-1.2-flash',
]);
const RETURN_LAST_FRAME_MODELS = new Set([
  'seedance-2',
  'seedance-2-fast',
  'seedance-2-mini',
  'seedance-2.5',
  'seedance-2.5-flash',
]);
const OUTPUT_FORMAT_MODELS = new Set(['seedance-2.5', 'seedance-2.5-flash']);
const TASK_TYPE_MODELS = new Set([
  'seedance-2.5',
  'seedance-2.6',
  'seedance-2.6-flash',
  'happywan',
  'happywan-prime',
  'muse-video-2',
]);
const DRAFT_MODELS = new Set(['seedance-2.5', 'kling-v4.5-preview']);
const ALWAYS_AUDIO_MODELS = new Set([
  ...SEEDANCE_BETA_MODELS,
  'happywan-beta',
  'pixverse-v7',
]);
const NO_FRAME_MODELS = new Set([
  'kling-v4',
  ...SEEDANCE_BETA_MODELS,
  'happywan-beta',
  'pixverse-v7',
  'muse-video-2',
]);
const SEED_LIMITS: Record<string, readonly [number, number]> = {
  'qwen-image-2.1': [0, 2_147_483_647],
  'minimax-h3-normal': [0, 4_294_967_295],
  'minimax-h3-max': [0, 4_294_967_295],
  'minimax-h3-max-turbo': [0, 4_294_967_295],
  happywan: [0, 2_147_483_647],
  'happywan-prime': [0, 2_147_483_647],
  'magi-2': [0, 2_147_483_647],
  'seedance-2': [-1, 4_294_967_295],
  'seedance-2-fast': [-1, 4_294_967_295],
  'seedance-2-mini': [-1, 4_294_967_295],
  'seedance-2.5': [-1, 4_294_967_295],
  'seedance-2.5-flash': [-1, 4_294_967_295],
  'seedance-2.6': [-1, 4_294_967_295],
  'seedance-2.6-flash': [-1, 4_294_967_295],
};

const BEATAPI_REQUEST_TIMEOUT_MS = 30_000;
const MAX_BEATAPI_RESPONSE_BYTES = 1_000_000;

const inputSchema = z.object({
  prompt: z.string(),
  aspect_ratio: z.string().optional(),
  wmDuration: z.string().optional(),
  wmOutputQuality: z.string().optional(),
  wmSound: z.boolean().optional(),
  mode: z.enum(['quality', 'fast', 'lite']).optional(),
  image_urls: z.array(z.string().url()).optional(),
  image_url: z.string().url().optional(),
  video_urls: z.array(z.string().url()).optional(),
  video_url: z.string().url().optional(),
  audio_urls: z.array(z.string().url()).optional(),
  analysis_depth: z.enum(['standard', 'deep']).optional(),
  max_output_tokens: z.number().int().min(256).max(8192).optional(),
  sourceVideoDurationSeconds: z.number().positive().optional(),
  characterOrientation: z.enum(['image', 'video']).optional(),
  backgroundSource: z.enum(['input_image', 'input_video']).optional(),
  seed: z.number().int().min(-1).max(4_294_967_295).optional(),
  task_type: z.enum(['auto', 'reference', 'edit', 'extend']).optional(),
  output_format: z.enum(['mp4', 'mov']).optional(),
  return_last_frame: z.boolean().optional(),
  draft: z.boolean().optional(),
  draft_task_id: z.string().trim().min(1).max(200).optional(),
  audio_prompt: z.string().trim().min(1).max(2000).optional(),
  keyframes: z
    .array(
      z
        .object({
          timestamp: z.number().min(0).max(30),
          prompt: z.string().trim().min(1).max(2000),
        })
        .strict()
    )
    .min(1)
    .max(20)
    .optional(),
  scenes: z
    .array(
      z
        .object({
          prompt: z.string().trim().min(1).max(2000),
          duration: z.number().int().min(4).max(30),
        })
        .strict()
    )
    .min(1)
    .max(10)
    .optional(),
});

export const validateBeatApiTaskInput = ({
  effectType,
  model,
  input,
}: {
  effectType: number;
  model: string;
  input: Record<string, unknown>;
}) => {
  const unknownKeys = Object.keys(input).filter(
    (key) => !(key in inputSchema.shape)
  );
  if (unknownKeys.length > 0) {
    throw new Error(`Unsupported model parameters: ${unknownKeys.join(', ')}`);
  }
  const parsed = inputSchema.parse(input);
  return buildBeatApiTaskRequest({ effectType, model, input: parsed });
};

type BeatApiMedia = {
  type?: unknown;
  url?: unknown;
  mime_type?: unknown;
};

type BeatApiTask = {
  id?: unknown;
  status?: unknown;
  stage?: unknown;
  request_id?: unknown;
  error_code?: unknown;
  error_message?: unknown;
  output?: {
    media?: BeatApiMedia[];
    r2_url?: unknown;
    text?: unknown;
    usage?: unknown;
  } | null;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : null;

const readString = (value: unknown) =>
  typeof value === 'string' && value ? value : null;

const parseDuration = (value: string | undefined) => {
  if (!value) return undefined;
  const duration = Number.parseInt(value.replace(/s$/i, ''), 10);
  return Number.isFinite(duration) ? duration : undefined;
};

const imageUrlsFromInput = (input: z.infer<typeof inputSchema>) =>
  input.image_urls?.length
    ? input.image_urls
    : input.image_url
      ? [input.image_url]
      : [];

const mapImageResolution = (value: string | undefined) => {
  if (value?.toLowerCase() === '4k') return '4K';
  if (value?.toLowerCase() === '2k') return '2K';
  return '1K';
};

const mapVideoResolution = (
  value: string | undefined,
  fallback: string
) => {
  const normalized = value?.toLowerCase();
  if (!normalized) return fallback;
  if (normalized === '4k') return '4K';
  if (normalized === '2k') return '2K';
  return normalized;
};

const mapMinimaxResolution = (value: string | undefined) => {
  const normalized = value?.toLowerCase();
  if (normalized === '2k') return '2K';
  if (normalized === '480p' || normalized === '1080p') return normalized;
  return '768p';
};

const mapMinimaxMaxResolution = (value: string | undefined) => {
  const normalized = value?.toLowerCase();
  if (normalized === '480p' || normalized === '1080p') return normalized;
  return '768p';
};

const validateModelSeed = (model: string, seed: number | undefined) => {
  if (seed === undefined) return;
  const limits = SEED_LIMITS[model];
  if (!limits) {
    throw new Error(`${model} does not support seed`);
  }
  const [min, max] = limits;
  if (model === 'qwen-image-2.1' && seed > max) {
    throw new Error('Qwen Image 2.1 seed must not exceed 2147483647');
  }
  if (seed < min || seed > max) {
    throw new Error(`${model} seed must be between ${min} and ${max}`);
  }
};

const mapKlingResolution = (value: string | undefined) => {
  const quality = value?.toLowerCase();
  if (quality === '4k') throw new Error('Kling 3 supports std or pro resolution, not 4K');
  if (quality === 'pro' || quality === '1080p') return 'pro';
  return 'std';
};

const mapMotionControlResolution = (value: string | undefined) =>
  value?.toLowerCase() === '1080p' || value?.toLowerCase() === 'pro'
    ? '1080p'
    : '720p';

const mapVeoQuality = (mode: string | undefined) => {
  if (mode === 'fast') return 'Fast';
  if (mode === 'lite') return 'Lite';
  return 'Quality';
};

const mapVeoResolution = (value: string | undefined) => {
  const quality = value?.toLowerCase();
  if (quality === '4k') return '4K';
  if (quality === '1080p') return '1080p';
  return '720p';
};

const assertAtMost = (label: string, count: number, max: number) => {
  if (count > max) {
    throw new Error(`${label} accepts at most ${max} references`);
  }
};

const resolveImageIndexForRole = ({
  prompt,
  role,
  imageCount,
}: {
  prompt: string;
  role: 'first' | 'last';
  imageCount: number;
}): number | null => {
  const directivePattern = new RegExp(
    `@Image(\\d+)\\s+as\\s+the\\s+${role}\\s+frame\\b`,
    'giu'
  );
  for (const match of prompt.matchAll(directivePattern)) {
    const imageIndex = Number.parseInt(match[1] ?? '', 10) - 1;
    if (imageIndex >= 0 && imageIndex < imageCount) return imageIndex;
  }
  return null;
};

const resolveExplicitFrameImages = ({
  prompt,
  images,
}: {
  prompt: string;
  images: string[];
}): string[] | null => {
  const firstIndex = resolveImageIndexForRole({
    prompt,
    role: 'first',
    imageCount: images.length,
  });
  if (images.length === 1) {
    return firstIndex === 0 ? images : null;
  }
  if (images.length !== 2) return null;

  const lastIndex = resolveImageIndexForRole({
    prompt,
    role: 'last',
    imageCount: images.length,
  });
  if (
    firstIndex === null ||
    lastIndex === null ||
    firstIndex === lastIndex
  ) {
    return null;
  }
  return [images[firstIndex], images[lastIndex]];
};

const resolveVideoReferenceFields = ({
  model,
  prompt,
  images,
  videoUrls,
  audioUrls,
}: {
  model: string;
  prompt: string;
  images: string[];
  videoUrls: string[];
  audioUrls: string[];
}) => {
  if (model === 'wan-3.0' || model === 'wan-3.0-prime') {
    const contract = getBeatApiVideoReferenceContract(model)!;
    if (images.length && (videoUrls.length || audioUrls.length)) throw new Error(`${model} images cannot be combined with video or audio references`);
    assertAtMost(`${model} image input`, images.length, contract.maxReferenceImages);
    assertAtMost(`${model} video references`, videoUrls.length, contract.maxReferenceVideos);
    assertAtMost(`${model} audio references`, audioUrls.length, contract.maxReferenceAudios);
    return {
      mode:
        images.length || videoUrls.length || audioUrls.length ? 'reference' : 'text',
      fields: {
        ...(images.length ? { images } : {}),
        ...(videoUrls.length ? { reference_videos: videoUrls } : {}),
        ...(audioUrls.length ? { reference_audios: audioUrls } : {}),
      },
    } as const;
  }

  if (model === 'happyhorse-1.0' || model === 'happyhorse-1.1') {
    assertAtMost(`${model} image input`, images.length, 9);
    if (images.length === 0) {
      throw new Error(`${model} requires at least one image`);
    }
    if (videoUrls.length || audioUrls.length) {
      throw new Error(`${model} does not support reference video or audio`);
    }
    return { mode: 'image', fields: { images } } as const;
  }

  if (
    model === 'minimax-h3-max' ||
    model === 'minimax-h3-max-turbo' ||
    model === 'kling-v4.5-preview'
  ) {
    assertAtMost(`${model} frame input`, images.length, 2);
    if (videoUrls.length || audioUrls.length) {
      throw new Error(`${model} does not support reference video or audio`);
    }
    return {
      mode: images.length === 2 ? 'frames' : images.length === 1 ? 'image' : 'text',
      fields: images.length ? { images } : {},
    } as const;
  }

  const requestedFrames = resolveExplicitFrameImages({ prompt, images });
  if (model === 'kling-v4' && requestedFrames) {
    throw new Error('Kling 4 frame mode is not yet supported in this workspace; use reference images instead');
  }
  if (NO_FRAME_MODELS.has(model) && requestedFrames) {
    throw new Error(
      `${model} does not support first or last frame mode; use reference images instead`
    );
  }
  const frameImages = requestedFrames;
  if (frameImages && (videoUrls.length || audioUrls.length)) {
    throw new Error('Frame input cannot be combined with reference video or audio');
  }

  if (model === 'kling-3') {
    assertAtMost('Kling 3', images.length, 2);
    if (videoUrls.length || audioUrls.length) {
      throw new Error('Kling 3 does not support reference video or audio');
    }
    if (images.length > 0 && !frameImages) {
      throw new Error(
        'Kling 3 image input must explicitly assign @Image as the first frame or first and last frames'
      );
    }
    return {
      mode:
        frameImages?.length === 2
          ? 'frames'
          : frameImages?.length === 1
            ? 'image'
            : 'text',
      fields: frameImages ? { images: frameImages } : {},
    } as const;
  }

  const contract = getBeatApiVideoReferenceContract(model);
  if (!contract) {
    if (images.length || videoUrls.length || audioUrls.length) {
      throw new Error(`${model} does not support reference media`);
    }
    return { mode: 'text', fields: {} } as const;
  }

  if (frameImages) {
    if (
      (model === 'grok-imagine-video-1.5' || model === 'kling-v4-flash') &&
      frameImages.length !== 1
    ) {
      throw new Error(
        `${model === 'kling-v4-flash' ? 'Kling V4 Flash' : 'Grok Imagine Video 1.5'} supports one first frame only`
      );
    }
    return {
      mode: frameImages.length === 2 ? 'frames' : 'image',
      fields: { images: frameImages },
    } as const;
  }

  if (model === 'kling-v4' && images.length + videoUrls.length + audioUrls.length > 15) throw new Error('Kling 4 accepts at most 15 total references');
  if (model === 'muse-video-2' && images.length + videoUrls.length + audioUrls.length > 20) {
    throw new Error('Muse Video 2 accepts at most 20 total references');
  }
  if (model === 'pixverse-v7' && images.length === 0 && videoUrls.length === 0) {
    throw new Error('PixVerse V7 requires at least one reference image or video');
  }
  if (GEMINI_OMNI_MODELS.has(model) && videoUrls.length > 0 && images.length === 0) {
    throw new Error(`${model} reference_videos require at least one image in reference_images`);
  }

  const usesReferenceMode =
    images.length > 0 || videoUrls.length > 0 || audioUrls.length > 0;
  if (!usesReferenceMode) return { mode: 'text', fields: {} } as const;

  assertAtMost(
    `${model} image reference mode`,
    images.length,
    contract.maxReferenceImages
  );
  assertAtMost(
    `${model} video reference mode`,
    videoUrls.length,
    contract.maxReferenceVideos
  );
  assertAtMost(
    `${model} audio reference mode`,
    audioUrls.length,
    contract.maxReferenceAudios
  );
  if (
    audioUrls.length > 0 &&
    images.length === 0 &&
    videoUrls.length === 0 &&
    !contract.allowsAudioOnly
  ) {
    throw new Error(
      `${model} audio reference requires at least one image or video reference`
    );
  }

  return {
    mode: 'reference',
    fields: {
      ...(images.length ? { reference_images: images } : {}),
      ...(videoUrls.length ? { reference_videos: videoUrls } : {}),
      ...(audioUrls.length ? { reference_audios: audioUrls } : {}),
    },
  } as const;
};

export const buildBeatApiTaskRequest = ({
  effectType,
  model,
  input,
}: {
  effectType: number;
  model: string;
  input: z.infer<typeof inputSchema>;
}) => {
  const images = imageUrlsFromInput(input);
  const prompt = input.prompt.trim();

  if (effectType === 3) {
    if (model !== 'video-analysis') {
      throw new Error(`Unsupported BeatAPI analysis model: ${model}`);
    }
    if (!input.video_url) {
      throw new Error('Video analysis requires one uploaded video');
    }
    return {
      path: '/v1/video-analysis/tasks',
      body: {
        video_url: input.video_url,
        prompt,
        analysis_depth: input.analysis_depth ?? 'standard',
        max_output_tokens:
          input.max_output_tokens ?? VIDEO_ANALYSIS_DEFAULT_OUTPUT_TOKENS,
      },
    };
  }

  if (effectType === 2) {
    if (!IMAGE_MODELS.has(model)) {
      throw new Error(`Unsupported BeatAPI image model: ${model}`);
    }
    validateModelSeed(model, input.seed);
    assertAtMost(model, images.length, getBeatApiImageReferenceLimit(model));
    if (
      model === 'grok-imagine-image-2.0' &&
      images.length === 0 &&
      input.aspect_ratio === 'auto'
    ) {
      throw new Error(
        'Grok Imagine Image 2.0 auto aspect ratio requires a reference image'
      );
    }

    return {
      path: '/v1/images/tasks',
      body: {
        model,
        prompt,
        ...(images.length > 0 ? { images } : {}),
        ...(input.aspect_ratio ? { aspect_ratio: input.aspect_ratio } : {}),
        ...(model === 'nano-banana-2' ||
        model === 'nano-banana-2.1' ||
        model === 'seedream-5-lite' ||
        model === 'qwen-image-2.1' ||
        model === 'nano-banana-pro' ||
        model === 'gpt-image-2' ||
        model === 'gpt-image-2.5-flare' ||
        model === 'gpt-image-2.5-sunburst' ||
        model === 'seedream-5-pro'
          ? { resolution: mapImageResolution(input.wmOutputQuality ?? (model === 'seedream-5-lite' ? '2k' : undefined)) }
          : {}),
        ...(model === 'qwen-image-2.1' && input.seed !== undefined ? { seed: input.seed } : {}),
      },
    };
  }

  if (effectType !== 1 || !VIDEO_MODELS.has(model)) {
    throw new Error(`Unsupported BeatAPI video model: ${model}`);
  }

  if (
    model === 'kling-2.6-motion-control' ||
    model === 'kling-3-motion-control'
  ) {
    if (images.length !== 1) {
      throw new Error('Kling Motion Control requires exactly one image');
    }
    if (input.video_urls?.length !== 1) {
      throw new Error('Kling Motion Control requires exactly one motion video');
    }
    if (
      !isPublicHttpMediaUrl(images[0]) ||
      !isPublicHttpMediaUrl(input.video_urls[0])
    ) {
      throw new Error(
        'Kling Motion Control inputs must use public HTTP(S) URLs'
      );
    }
    if (
      input.sourceVideoDurationSeconds !== undefined &&
      (input.sourceVideoDurationSeconds < 3 ||
        input.sourceVideoDurationSeconds > 30)
    ) {
      throw new Error('Kling Motion Control video must be between 3 and 30 seconds');
    }
    const characterOrientation = input.characterOrientation ?? 'video';
    if (
      characterOrientation === 'image' &&
      (input.sourceVideoDurationSeconds ?? 0) > 10
    ) {
      throw new Error(
        'Image orientation supports motion videos up to 10 seconds'
      );
    }

    return {
      path: '/v1/videos/tasks',
      body: {
        model,
        prompt,
        images,
        reference_videos: input.video_urls,
        resolution: mapMotionControlResolution(input.wmOutputQuality),
        character_orientation: characterOrientation,
        ...(model === 'kling-3-motion-control'
          ? { background_source: input.backgroundSource ?? 'input_video' }
          : {}),
      },
    };
  }

  validateModelSeed(model, input.seed);
  if (input.draft !== undefined && !DRAFT_MODELS.has(model)) {
    throw new Error(`${model} does not support draft mode`);
  }
  if (input.draft_task_id !== undefined && !DRAFT_MODELS.has(model)) {
    throw new Error(`${model} does not support draft_task_id`);
  }
  if (input.draft && input.draft_task_id) {
    throw new Error(`${model} cannot combine draft and draft_task_id`);
  }
  if (input.task_type !== undefined && !TASK_TYPE_MODELS.has(model)) {
    throw new Error(`${model} does not support task_type`);
  }
  if (input.output_format !== undefined && !OUTPUT_FORMAT_MODELS.has(model)) {
    throw new Error(`${model} does not support output_format`);
  }
  if (
    input.return_last_frame !== undefined &&
    !RETURN_LAST_FRAME_MODELS.has(model)
  ) {
    throw new Error(`${model} does not support return_last_frame`);
  }
  if (input.audio_prompt !== undefined && model !== 'muse-video-2') {
    throw new Error(`${model} does not support audio_prompt`);
  }
  if (input.keyframes !== undefined && model !== 'muse-video-2') {
    throw new Error(`${model} does not support keyframes`);
  }
  if (input.scenes !== undefined && model !== 'muse-video-2') {
    throw new Error(`${model} does not support scenes`);
  }
  if (input.draft_task_id) {
    if (
      images.length > 0 ||
      (input.video_urls?.length ?? 0) > 0 ||
      (input.audio_urls?.length ?? 0) > 0
    ) {
      throw new Error(`${model} draft_task_id cannot be combined with media inputs`);
    }
    if (model === 'kling-v4.5-preview') {
      const resolution = mapVideoResolution(input.wmOutputQuality, '1080p');
      if (resolution !== '1080p') {
        throw new Error('Kling 4.5 Preview draft_task_id only supports 1080p resolution');
      }
      return {
        path: '/v1/videos/tasks',
        body: {
          model,
          draft_task_id: input.draft_task_id,
          resolution,
        },
      };
    }
    const resolution = mapVideoResolution(input.wmOutputQuality, '1080p');
    if (resolution !== '1080p' && resolution !== '4K') {
      throw new Error('Seedance 2.5 draft_task_id only supports 1080p or 4K resolution');
    }
    return {
      path: '/v1/videos/tasks',
      body: {
        model,
        draft_task_id: input.draft_task_id,
        resolution,
        ...(input.output_format ? { output_format: input.output_format } : {}),
        ...(input.return_last_frame !== undefined
          ? { return_last_frame: input.return_last_frame }
          : {}),
      },
    };
  }
  if (input.draft) {
    const requestedResolution = input.wmOutputQuality?.toLowerCase();
    if (requestedResolution && requestedResolution !== '480p') {
      throw new Error(`${model} draft mode requires 480p resolution`);
    }
  }
  if (ALWAYS_AUDIO_MODELS.has(model) && input.wmSound === false) {
    throw new Error(
      `${model} always generates audio; wmSound false is not accepted`
    );
  }

  const duration = parseDuration(input.wmDuration);
  const videoUrls = input.video_urls ?? [];
  const audioUrls = input.audio_urls ?? [];
  const references = resolveVideoReferenceFields({
    model,
    prompt,
    images,
    videoUrls,
    audioUrls,
  });
  if (input.task_type) {
    if (
      (input.task_type === 'edit' || input.task_type === 'extend') &&
      videoUrls.length === 0
    ) {
      throw new Error(`${model} task_type "${input.task_type}" requires a reference video`);
    }
    if (
      input.task_type === 'reference' &&
      images.length === 0 &&
      videoUrls.length === 0 &&
      audioUrls.length === 0
    ) {
      throw new Error(`${model} task_type "reference" requires reference inputs`);
    }
  }
  if (
    model === 'grok-imagine-video-1.5' &&
    input.wmOutputQuality === '1080p' &&
    images.length > 1
  ) {
    throw new Error(
      'Grok Imagine Video 1.5 1080p accepts at most one image'
    );
  }
  if (HAPPYWAN_OFFICIAL_MODELS.has(model)) {
    if (input.aspect_ratio === 'adaptive' && videoUrls.length === 0) {
      throw new Error(
        `${model} aspect_ratio "adaptive" requires at least one reference video`
      );
    }
    if (
      (input.task_type === 'edit' || input.task_type === 'extend') &&
      input.aspect_ratio &&
      input.aspect_ratio !== 'adaptive'
    ) {
      throw new Error(
        `${model} task_type "${input.task_type}" only accepts omitted or adaptive aspect_ratio`
      );
    }
  }
  if (model === 'muse-video-2') {
    const generateAudio = input.wmSound ?? true;
    if (input.audio_prompt && generateAudio === false) {
      throw new Error('Muse Video 2 audio_prompt cannot be combined with generate_audio false');
    }
    if (
      input.keyframes?.length &&
      (input.scenes?.length || input.task_type === 'extend')
    ) {
      throw new Error('Muse Video 2 keyframes cannot be combined with scenes or extend');
    }
    if (input.scenes?.length) {
      if (input.task_type === 'edit' || input.task_type === 'extend') {
        throw new Error('Muse Video 2 scenes work in generate mode only');
      }
      const totalSceneSeconds = input.scenes.reduce(
        (sum, scene) => sum + scene.duration,
        0
      );
      if (totalSceneSeconds > 300) {
        throw new Error('Muse Video 2 scenes cannot exceed 300 total seconds');
      }
    }
  }
  const aspectRatio =
    (model === 'minimax-h3' || model === 'minimax-h3-fast') &&
    references.mode === 'text' &&
    input.aspect_ratio === 'adaptive'
      ? '16:9'
      : (model === 'grok-imagine-video-1.5' || model === 'kling-v4-flash') &&
          references.mode === 'image'
        ? undefined
        : model === 'magi-2' &&
            (references.mode === 'image' || references.mode === 'frames')
          ? undefined
          : model === 'minimax-h3-max' || model === 'minimax-h3-max-turbo'
            ? undefined
            : input.aspect_ratio;
  if (
    model === 'seedance-2' &&
    references.mode === 'reference' &&
    input.wmOutputQuality === '1080p'
  ) {
    throw new Error(
      'Seedance 2 does not support 1080p in reference image mode'
    );
  }
  if (
    model === 'veo-3.1' &&
    references.mode === 'reference' &&
    aspectRatio === 'auto'
  ) {
    throw new Error(
      'Veo 3.1 reference mode requires aspect_ratio 16:9 or 9:16'
    );
  }
  const body: Record<string, unknown> = {
    model: model === 'kling-3' ? 'kling-v3' : model,
    prompt: model === 'kling-v4' ? prompt.replace(/@Image(\d+)/gi, '@image_$1').replace(/@Video(\d+)/gi, '@video_$1').replace(/@Audio(\d+)/gi, '@voice_$1') : prompt,
    ...references.fields,
    ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
  };

  const omitDuration =
    model === 'veo-3.1' ||
    (HAPPYWAN_OFFICIAL_MODELS.has(model) && input.task_type === 'edit') ||
    (model === 'muse-video-2' && Boolean(input.scenes?.length));
  if (!omitDuration && duration) {
    body.duration = duration;
  }

  if (model === 'minimax-h3' || model === 'minimax-h3-fast') {
    const resolution = mapMinimaxResolution(input.wmOutputQuality);
    if (resolution === '2K' && duration !== undefined && duration > 15) {
      throw new Error('MiniMax H3 2K supports durations up to 15 seconds');
    }
    body.resolution = resolution;
  } else if (model === 'minimax-h3-normal') {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '768p');
    if (input.seed !== undefined) body.seed = input.seed;
  } else if (model === 'kling-v4') {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
  } else if (model === 'kling-v4-flash') {
    body.resolution = '720p';
  } else if (model === 'kling-v4.5-preview') {
    body.resolution = input.draft
      ? '480p'
      : mapVideoResolution(input.wmOutputQuality, '1080p');
    body.generate_audio = input.wmSound ?? true;
    if (input.draft) body.draft = true;
  } else if (
    model === 'minimax-h3-max' ||
    model === 'minimax-h3-max-turbo'
  ) {
    body.resolution = mapMinimaxMaxResolution(input.wmOutputQuality);
    if (input.seed !== undefined) body.seed = input.seed;
  } else if (
    model === 'wan-3.0' ||
    model === 'wan-3.0-prime' ||
    model === 'happyhorse-1.0' ||
    model === 'happyhorse-1.1'
  ) {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
  } else if (HAPPYWAN_OFFICIAL_MODELS.has(model)) {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
    body.generate_audio = input.wmSound ?? true;
    if (input.seed !== undefined) body.seed = input.seed;
    if (input.task_type) body.task_type = input.task_type;
  } else if (model === 'happywan-beta') {
    const resolution = mapVideoResolution(input.wmOutputQuality, '720p');
    if (resolution === '480p' && videoUrls.length > 0) {
      if (duration !== undefined && duration < 5) {
        throw new Error('HappyWan Beta 480p with reference videos requires duration 5-45 seconds');
      }
      if (aspectRatio === '21:9') {
        throw new Error('HappyWan Beta 480p with reference videos does not support 21:9');
      }
    }
    body.resolution = resolution;
    body.generate_audio = true;
  } else if (SEEDANCE_OFFICIAL_MODELS.has(model)) {
    body.resolution = input.draft
      ? '480p'
      : mapVideoResolution(input.wmOutputQuality, '720p');
    if (model !== 'seedance-2-mini') {
      body.generate_audio = input.wmSound ?? true;
    }
    if (input.seed !== undefined) body.seed = input.seed;
    if (input.output_format && OUTPUT_FORMAT_MODELS.has(model)) {
      body.output_format = input.output_format;
    }
    if (
      input.return_last_frame !== undefined &&
      RETURN_LAST_FRAME_MODELS.has(model)
    ) {
      body.return_last_frame = input.return_last_frame;
    }
    if (input.task_type && TASK_TYPE_MODELS.has(model)) {
      body.task_type = input.task_type;
    }
    if (input.draft && model === 'seedance-2.5') {
      body.draft = true;
    }
  } else if (SEEDANCE_BETA_MODELS.has(model)) {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
    body.generate_audio = true;
  } else if (GEMINI_OMNI_MODELS.has(model)) {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
  } else if (model === 'magi-2') {
    body.resolution = '1080p';
    body.generate_audio = input.wmSound ?? true;
    if (input.seed !== undefined) body.seed = input.seed;
  } else if (model === 'pixverse-v7') {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
    body.generate_audio = true;
  } else if (model === 'muse-video-2') {
    body.resolution = '720p';
    body.generate_audio = input.wmSound ?? true;
    if (input.audio_prompt) body.audio_prompt = input.audio_prompt;
    if (input.task_type) body.task_type = input.task_type;
    if (input.keyframes?.length) body.keyframes = input.keyframes;
    if (input.scenes?.length) body.scenes = input.scenes;
  } else if (model === 'veo-3.1') {
    body.resolution = mapVeoResolution(input.wmOutputQuality);
    const requestedQuality = mapVeoQuality(input.mode);
    body.quality =
      references.mode === 'reference' && requestedQuality === 'Quality'
        ? 'Fast'
        : requestedQuality;
  } else if (model === 'kling-3') {
    body.resolution = mapKlingResolution(input.wmOutputQuality);
    body.sound = input.wmSound ?? true;
  } else if (model === 'grok-imagine-video-1.5') {
    body.resolution = mapVideoResolution(input.wmOutputQuality, '720p');
  }

  return { path: '/v1/videos/tasks', body };
};

export const normalizeBeatApiTaskResult = (task: BeatApiTask): GenerationResult => {
  const taskId = readString(task.id);
  if (!taskId) {
    return { status: 'failed', error: 'BeatAPI response did not include a task id' };
  }

  const status = readString(task.status)?.toLowerCase() || 'queued';
  const media = Array.isArray(task.output?.media) ? task.output.media : [];
  const resultUrls = media
    .map((item) => readString(item.url))
    .filter((item): item is string => Boolean(item));
  const r2Url = readString(task.output?.r2_url);
  const untrustedMediaUrl = [...resultUrls, ...(r2Url ? [r2Url] : [])].find(
    (url) => !isOfficialBeatApiMediaUrl(url)
  );
  if (untrustedMediaUrl) {
    return {
      status: 'failed',
      error: 'BeatAPI response included an untrusted media URL',
    };
  }
  const imageUrls = media
    .filter((item) => item.type === 'image')
    .map((item) => readString(item.url))
    .filter((item): item is string => Boolean(item));
  const videoUrls = media
    .filter((item) => item.type === 'video')
    .map((item) => readString(item.url))
    .filter((item): item is string => Boolean(item));
  const resultUrl = r2Url ?? resultUrls[0] ?? null;
  const analysisText = readString(task.output?.text);
  const output = {
    taskId,
    provider: 'beatapi',
    requestId: readString(task.request_id),
    stage: readString(task.stage),
    ...(resultUrl ? { result_url: resultUrl } : {}),
    ...(resultUrls.length ? { resultUrls } : {}),
    ...(imageUrls.length ? { image_urls: imageUrls } : {}),
    ...(videoUrls.length ? { video_urls: videoUrls } : {}),
    ...(analysisText ? { analysis_text: analysisText } : {}),
    ...(task.output?.usage !== undefined ? { usage: task.output.usage } : {}),
  };

  if (status === 'succeeded') return { status: 'succeeded', output };
  if (status === 'failed') {
    return {
      status: 'failed',
      output,
      error:
        readString(task.error_message) ??
        readString(task.error_code) ??
        'BeatAPI task failed',
    };
  }
  if (status === 'queued' || status === 'pending') {
    return { status: 'pending', output };
  }
  return { status: 'processing', output };
};

const readBoundedJson = async (response: Response) => {
  const declaredLength = Number(response.headers.get('content-length'));
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_BEATAPI_RESPONSE_BYTES
  ) {
    throw new Error('BeatAPI response exceeded the 1 MB limit');
  }

  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BEATAPI_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Error('BeatAPI response exceeded the 1 MB limit');
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(bytes);
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

export class BeatApiAdapter extends BaseAdapter {
  private async resolveConfig() {
    const [baseUrl, apiKey] = await Promise.all([
      getConfig('BEATAPI_API_BASE_URL'),
      getConfig('BEATAPI_API_KEY'),
    ]);
    return getBeatCanvasProviderServerConfig({
      providerId: 'beatapi',
      baseUrl,
      apiKey,
    });
  }

  private async request(path: string, init?: RequestInit) {
    const config = await this.resolveConfig();
    if (!config.apiKey) {
      throw new Error('BEATAPI_API_KEY is not configured');
    }

    const response = await fetch(`${config.baseUrl}${path}`, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(BEATAPI_REQUEST_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
    const payload = await readBoundedJson(response);
    if (!response.ok) {
      const root = asRecord(payload);
      const error = asRecord(root?.error);
      throw new Error(
        readString(error?.message) ??
          readString(root?.message) ??
          `BeatAPI request failed with status ${response.status}`
      );
    }

    const root = asRecord(payload);
    const task = asRecord(root?.data);
    if (!task) throw new Error('BeatAPI response did not include task data');
    return task as BeatApiTask;
  }

  async createGeneration(input: unknown): Promise<GenerationResult> {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        status: 'failed',
        error: parsed.error.issues[0]?.message || 'Invalid input',
      };
    }

    try {
      const model = this.effect.model || '';
      let input = parsed.data;
      if (
        model === 'kling-2.6-motion-control' ||
        model === 'kling-3-motion-control'
      ) {
        const images = imageUrlsFromInput(input);
        if (images.length !== 1 || input.video_urls?.length !== 1) {
          throw new Error(
            images.length !== 1
              ? 'Kling Motion Control requires exactly one image'
              : 'Kling Motion Control requires exactly one motion video'
          );
        }
        const config = await this.resolveConfig();
        if (!config.apiKey) {
          throw new Error('BEATAPI_API_KEY is not configured');
        }
        const resolved = await ensureMotionControlInputUrls({
          imageUrl: images[0],
          videoUrl: input.video_urls[0],
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
        });
        input = {
          ...input,
          image_urls: [resolved.imageUrl],
          video_urls: [resolved.videoUrl],
        };
      }

      const request = buildBeatApiTaskRequest({
        effectType: this.effect.type,
        model,
        input,
      });
      const task = await this.request(request.path, {
        method: 'POST',
        body: JSON.stringify(request.body),
      });
      return normalizeBeatApiTaskResult(task);
    } catch (error) {
      return {
        status: 'failed',
        error: error instanceof Error ? error.message : 'BeatAPI request failed',
      };
    }
  }

  async checkStatus(taskId: string): Promise<GenerationResult> {
    try {
      return normalizeBeatApiTaskResult(
        await this.request(`/v1/tasks/${encodeURIComponent(taskId)}`)
      );
    } catch (error) {
      return {
        status: 'failed',
        error: error instanceof Error ? error.message : 'BeatAPI request failed',
      };
    }
  }
}

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildBeatApiTaskRequest } from '@/core/adapters/beatapi-adapter';
import { normalizeAssetFirstGenerationRequest } from '@/core/commands/generation-contract';
import {
  listGenerationModelDescriptors,
  validateGenerationModelInput,
} from '@/core/generation-providers/model-catalog';
import { getWorkspaceMediaSchema } from './workspace-media';
import { findWorkspaceModelOption, getWorkspaceModelsByType } from './workspace-models';

const img = (n = 1) => `https://media.beatapi.io/reference-${n}.png`;
const vid = (n = 1) => `https://media.beatapi.io/reference-${n}.mp4`;
const aud = (n = 1) => `https://media.beatapi.io/reference-${n}.mp3`;

const NEW_LIVE_VIDEO_MODELS = [
  'seedance-2-beta',
  'seedance-2-fast-beta',
  'seedance-2.5-beta',
  'seedance-2.5-flash',
  'seedance-2.5-flash-beta',
  'seedance-2.6',
  'seedance-2.6-beta',
  'seedance-2.6-flash',
  'seedance-2.6-flash-beta',
  'happywan',
  'happywan-prime',
  'happywan-beta',
  'gemini-omni-1.1-flash',
  'gemini-omni-1.2-flash',
  'kling-v4-flash',
  'kling-v4.5-preview',
  'magi-2',
  'pixverse-v7',
  'muse-video-2',
] as const;

test('all 19 live video models are discoverable and retired magi-2-beta is absent', () => {
  const ids = new Set(listGenerationModelDescriptors().map((model) => model.id));
  for (const id of NEW_LIVE_VIDEO_MODELS) {
    assert.ok(ids.has(id), `missing ${id}`);
  }
  assert.ok(!ids.has('magi-2-beta'));
});

test('drifted existing video models match live duration and resolution contracts', () => {
  const videoModels = getWorkspaceModelsByType('ai-video');
  const h3 = findWorkspaceModelOption(videoModels, 'minimax-h3');
  const h3Fast = findWorkspaceModelOption(videoModels, 'minimax-h3-fast');
  const h3Max = findWorkspaceModelOption(videoModels, 'minimax-h3-max');
  const h3MaxTurbo = findWorkspaceModelOption(videoModels, 'minimax-h3-max-turbo');
  const seedance25 = findWorkspaceModelOption(videoModels, 'seedance-2.5');

  assert.equal(h3?.supportedDurations?.length, 27);
  assert.deepEqual(h3?.supportedOutputQualities, ['480p', '768p', '1080p', '2k']);
  assert.equal(h3Fast?.supportedDurations?.length, 27);
  assert.deepEqual(h3Fast?.supportedOutputQualities, ['480p', '768p', '1080p', '2k']);
  assert.equal(h3Max?.supportedDurations?.length, 11);
  assert.deepEqual(h3Max?.supportedOutputQualities, ['480p', '768p', '1080p']);
  assert.equal(h3MaxTurbo?.supportedDurations?.length, 11);
  assert.deepEqual(h3MaxTurbo?.supportedOutputQualities, ['480p', '768p', '1080p']);
  assert.deepEqual(seedance25?.supportedOutputQualities, ['480p', '720p', '1080p', '4k']);

  assert.equal(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'minimax-h3',
      input: { prompt: 'City pan', wmDuration: '30s', wmOutputQuality: '1080p' },
    }).body.resolution,
    '1080p'
  );
  assert.throws(
    () =>
      buildBeatApiTaskRequest({
        effectType: 1,
        model: 'minimax-h3-fast',
        input: { prompt: 'Too long in 2K', wmDuration: '16s', wmOutputQuality: '2k' },
      }),
    /2K supports durations up to 15 seconds/
  );
  assert.equal(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'minimax-h3-max',
      input: { prompt: 'Longer max clip', wmDuration: '12s', wmOutputQuality: '1080p' },
    }).body.resolution,
    '1080p'
  );
  assert.equal(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'seedance-2.5',
      input: { prompt: '4K shot', wmDuration: '5s', wmOutputQuality: '4k' },
    }).body.resolution,
    '4K'
  );
  assert.equal(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'veo-3.1',
      input: { prompt: '4K shot', mode: 'fast', wmOutputQuality: '4k' },
    }).body.resolution,
    '4K'
  );
});

test('Seedance 2.5 Flash, 2.6, 2.6 Flash, and Beta variants map contracts accurately', () => {
  assert.deepEqual(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'seedance-2.5-flash',
      input: {
        prompt: 'Motion reference',
        image_urls: [img()],
        video_urls: [vid()],
        audio_urls: [aud()],
        wmDuration: '10s',
        wmOutputQuality: '480p',
        wmSound: false,
        output_format: 'mov',
        return_last_frame: true,
        seed: -1,
      },
    }).body,
    {
      model: 'seedance-2.5-flash',
      prompt: 'Motion reference',
      reference_images: [img()],
      reference_videos: [vid()],
      reference_audios: [aud()],
      duration: 10,
      resolution: '480p',
      generate_audio: false,
      output_format: 'mov',
      return_last_frame: true,
      seed: -1,
    }
  );
  assert.deepEqual(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'seedance-2.6',
      input: {
        prompt: 'Extend the shot',
        video_urls: [vid()],
        wmDuration: '8s',
        wmOutputQuality: '4k',
        task_type: 'extend',
        seed: 7,
      },
    }).body,
    {
      model: 'seedance-2.6',
      prompt: 'Extend the shot',
      reference_videos: [vid()],
      duration: 8,
      resolution: '4K',
      generate_audio: true,
      task_type: 'extend',
      seed: 7,
    }
  );
  assert.throws(
    () => validateGenerationModelInput({
      modelId: 'seedance-2.5-flash',
      input: { prompt: 'x', task_type: 'edit' },
    }),
    /does not support task_type/
  );
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'seedance-2-beta',
      input: { prompt: 'x', video_urls: [vid()] },
    }),
    /at most 0 references/
  );
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'seedance-2.6-beta',
      input: { prompt: 'x', wmSound: false },
    }),
    /always generates audio/
  );
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'seedance-2.5-beta',
      input: { prompt: '@Image1 as the first frame', image_urls: [img()] },
    }),
    /does not support first or last frame mode/
  );
});

test('HappyWan supports 50 reference images, edit/extend, and Beta 480p limits', () => {
  assert.equal(getWorkspaceMediaSchema('happywan')?.image.max, 50);
  assert.equal(getWorkspaceMediaSchema('happywan-prime')?.image.max, 50);
  assert.equal(getWorkspaceMediaSchema('happywan-beta')?.image.max, 50);

  const refs = Array.from({ length: 50 }, (_, index) => ({
    assetId: `asset-${index}`,
    role: 'reference' as const,
  }));
  assert.equal(
    normalizeAssetFirstGenerationRequest({
      version: 2,
      projectId: 'project-1',
      mode: 'video',
      modelId: 'happywan',
      prompt: 'Combine references',
      references: refs,
      parameters: {},
    }).references.length,
    50
  );

  const editBody = buildBeatApiTaskRequest({
    effectType: 1,
    model: 'happywan',
    input: {
      prompt: 'Turn rain into snow',
      video_urls: [vid()],
      aspect_ratio: 'adaptive',
      wmDuration: '10s',
      wmOutputQuality: '1080p',
      task_type: 'edit',
      seed: 123,
    },
  }).body;
  assert.equal(editBody.duration, undefined);
  assert.equal(editBody.aspect_ratio, 'adaptive');
  assert.equal(editBody.task_type, 'edit');
  assert.equal(editBody.seed, 123);

  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'happywan-prime',
      input: { prompt: 'Bad adaptive', aspect_ratio: 'adaptive' },
    }),
    /requires at least one reference video/
  );
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'happywan',
      input: { prompt: 'Bad seed', seed: 2_147_483_648 },
    }),
    /seed must be between 0 and 2147483647/
  );
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'happywan-beta',
      input: {
        prompt: 'Short 480p video ref',
        video_urls: [vid()],
        wmDuration: '4s',
        wmOutputQuality: '480p',
      },
    }),
    /duration 5-45 seconds/
  );
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'happywan-beta',
      input: {
        prompt: 'Wide 480p video ref',
        video_urls: [vid()],
        aspect_ratio: '21:9',
        wmDuration: '5s',
        wmOutputQuality: '480p',
      },
    }),
    /does not support 21:9/
  );
});

test('Gemini Omni, Kling V4 Flash, Kling 4.5 Preview, Magi 2, PixVerse V7, and Muse Video 2 obey live contracts', () => {
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'gemini-omni-1.1-flash',
      input: { prompt: 'Video ref without image', video_urls: [vid()] },
    }),
    /require at least one image/
  );
  assert.equal(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'gemini-omni-1.2-flash',
      input: { prompt: 'High res', wmDuration: '15s', wmOutputQuality: '4k' },
    }).body.resolution,
    '4K'
  );

  const klingFlashFrame = buildBeatApiTaskRequest({
    effectType: 1,
    model: 'kling-v4-flash',
    input: {
      prompt: 'Use @Image1 as the first frame',
      image_urls: [img()],
      aspect_ratio: '16:9',
      wmDuration: '20s',
    },
  }).body;
  assert.deepEqual(klingFlashFrame.images, [img()]);
  assert.equal(klingFlashFrame.aspect_ratio, undefined);
  assert.equal(klingFlashFrame.resolution, '720p');
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'kling-v4-flash',
      input: {
        prompt: '@Image1 as the first frame and @Image2 as the last frame',
        image_urls: [img(1), img(2)],
      },
    }),
    /one first frame only/
  );

  assert.deepEqual(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'kling-v4.5-preview',
      input: { prompt: '', draft_task_id: 'draft-123', wmOutputQuality: '1080p' },
    }).body,
    { model: 'kling-v4.5-preview', draft_task_id: 'draft-123', resolution: '1080p' }
  );
  assert.equal(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'kling-v4.5-preview',
      input: { prompt: 'Preview draft', draft: true, wmDuration: '45s' },
    }).body.resolution,
    '480p'
  );

  const magiFrame = buildBeatApiTaskRequest({
    effectType: 1,
    model: 'magi-2',
    input: {
      prompt: '@Image1 as the first frame',
      image_urls: [img()],
      aspect_ratio: '21:9',
      seed: 9,
    },
  }).body;
  assert.equal(magiFrame.aspect_ratio, undefined);
  assert.equal(magiFrame.resolution, '1080p');
  assert.equal(magiFrame.seed, 9);

  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'pixverse-v7',
      input: { prompt: 'Text only' },
    }),
    /requires at least one reference image or video/
  );
  assert.deepEqual(
    buildBeatApiTaskRequest({
      effectType: 1,
      model: 'pixverse-v7',
      input: {
        prompt: 'Long reference clip',
        image_urls: [img()],
        wmDuration: '60s',
        wmOutputQuality: '2k',
      },
    }).body,
    {
      model: 'pixverse-v7',
      prompt: 'Long reference clip',
      reference_images: [img()],
      duration: 60,
      resolution: '2K',
      generate_audio: true,
    }
  );

  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'muse-video-2',
      input: {
        prompt: 'Too many total refs',
        image_urls: Array.from({ length: 18 }, (_, i) => img(i)),
        video_urls: [vid(1), vid(2)],
        audio_urls: [aud(1)],
      },
    }),
    /at most 20 total references/
  );
  const museScenes = buildBeatApiTaskRequest({
    effectType: 1,
    model: 'muse-video-2',
    input: {
      prompt: 'Multi-scene story',
      audio_prompt: 'Warm rain ambience',
      wmDuration: '10s',
      scenes: [
        { prompt: 'Scene 1', duration: 10 },
        { prompt: 'Scene 2', duration: 12 },
      ],
    },
  }).body;
  assert.equal(museScenes.duration, undefined);
  assert.equal(museScenes.audio_prompt, 'Warm rain ambience');
  assert.equal(museScenes.resolution, '720p');
  assert.throws(
    () => buildBeatApiTaskRequest({
      effectType: 1,
      model: 'muse-video-2',
      input: {
        prompt: 'Silent with audio prompt',
        wmSound: false,
        audio_prompt: 'Rain',
      },
    }),
    /cannot be combined with generate_audio false/
  );
});

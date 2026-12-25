import assert from 'node:assert/strict';
import test from 'node:test';
import { localizeModelError } from './localize-model-error';

test('local model contract errors use translatable messages without hiding provider errors', () => {
  const t = (key: string) => key;
  assert.equal(localizeModelError('Connect a BeatAPI API key before generating.', t), 'messages.providerKeyRequired');
  assert.equal(localizeModelError('wan-3.0 images cannot be combined with video or audio references', t), 'messages.mixedModelReferences');
  assert.equal(localizeModelError('Kling 4 frame mode is not yet supported in this workspace; use reference images instead', t), 'messages.kling4Frames');
  assert.equal(localizeModelError('Unsupported wmDuration for model wan-3.0-prime: 2s', t), 'messages.unsupportedModelParameter');
  assert.equal(localizeModelError('Qwen Image 2.1 seed must not exceed 2147483647', t), 'messages.invalidQwenSeed');
  assert.equal(localizeModelError('seedance-2-beta does not support first or last frame mode; use reference images instead', t), 'messages.frameModeUnsupported');
  assert.equal(localizeModelError('PixVerse V7 requires at least one reference image or video', t), 'messages.referenceMediaRequired');
  assert.equal(localizeModelError('happywan-beta always generates audio; wmSound false is not accepted', t), 'messages.audioAlwaysEnabled');
  assert.equal(localizeModelError('happywan seed must be between 0 and 2147483647', t), 'messages.invalidModelSeed');
  assert.equal(localizeModelError('MiniMax H3 2K supports durations up to 15 seconds', t), 'messages.minimax2kDurationLimit');
  assert.equal(localizeModelError('happywan aspect_ratio "adaptive" requires at least one reference video', t), 'messages.adaptiveRequiresVideo');
  assert.equal(localizeModelError('gemini-omni-1.1-flash reference_videos require at least one image in reference_images', t), 'messages.videoRefRequiresImage');
  assert.equal(localizeModelError('Unsupported task_type for model seedance-2.5-flash: edit', t), 'messages.unsupportedModelParameter');
  assert.equal(localizeModelError('Provider: insufficient balance', t), 'Provider: insufficient balance');
});

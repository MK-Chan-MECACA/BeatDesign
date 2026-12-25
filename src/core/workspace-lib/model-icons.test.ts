import assert from 'node:assert/strict';
import test from 'node:test';

import { getModelIconPathByModelId } from './model-icons';

test('all Kling models reuse the verified Kling SVG', () => {
  for (const modelId of [
    'kling-3',
    'kling-v4',
    'kling-v4-flash',
    'kling-v4.5-preview',
    'kling-2.6-motion-control',
    'kling-3-motion-control',
  ]) {
    assert.equal(
      getModelIconPathByModelId(modelId),
      '/model-icons/kling-color.svg'
    );
  }
});

test('all Seedance and Gemini Omni models reuse their vendor SVGs', () => {
  for (const modelId of [
    'seedance-2.5-flash',
    'seedance-2.6',
    'seedance-2.6-flash',
    'seedance-2-beta',
    'seedance-2-fast-beta',
    'seedance-2.5-beta',
    'seedance-2.5-flash-beta',
    'seedance-2.6-beta',
    'seedance-2.6-flash-beta',
  ]) {
    assert.equal(
      getModelIconPathByModelId(modelId),
      '/model-icons/bytedance-color.svg'
    );
  }
  for (const modelId of [
    'gemini-omni-1.1-flash',
    'gemini-omni-1.2-flash',
  ]) {
    assert.equal(
      getModelIconPathByModelId(modelId),
      '/model-icons/google-color.svg'
    );
  }
});

test('Grok Imagine image and video models reuse the Grok SVG', () => {
  for (const modelId of [
    'grok-imagine-image-2.0',
    'grok-imagine-video-1.5',
  ]) {
    assert.equal(getModelIconPathByModelId(modelId), '/model-icons/grok.svg');
  }
});

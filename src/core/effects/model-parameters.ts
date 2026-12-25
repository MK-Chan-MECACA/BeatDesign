import type { CanvasDraftCard } from '@/core/beatcanvas/canvas-types';
import {
  getWorkspaceEffectRegistryEntry,
  resolveWorkspaceEffectProviderModelVariant,
} from './effect-registry';

export function hasModelParameter(schema: unknown, field: string) {
  return Boolean(schema && typeof schema === 'object' && Object.prototype.hasOwnProperty.call(schema, field));
}

/** Cards can still hold a mode the model no longer offers; use its default. */
export function resolveDraftMode(
  draft: Pick<CanvasDraftCard, 'modelId' | 'mode'>
) {
  const entry = getWorkspaceEffectRegistryEntry(draft.modelId);
  return entry?.modeOptions?.length && !entry.modeOptions.includes(draft.mode)
    ? (entry.defaultMode ?? entry.modeOptions[0])
    : draft.mode;
}

export function buildDraftModelParameters(draft: CanvasDraftCard, schema: unknown) {
  const candidates: Record<string, unknown> = {
    ...draft.modelParameters,
    aspect_ratio: draft.aspectRatio,
    wmOutputQuality: draft.outputQuality,
    quality: draft.quality,
    ...(draft.type === 'video' ? {
      wmDuration: draft.duration,
      language: draft.language,
      mode: resolveDraftMode(draft),
      size: draft.quality,
      ...(hasModelParameter(schema, 'modelVariant') ? {
        modelVariant: resolveWorkspaceEffectProviderModelVariant({ modelId: draft.modelId, variant: draft.variant }),
      } : {}),
    } : {}),
  };
  return Object.fromEntries(Object.entries(candidates).filter(([key, value]) => value !== undefined && hasModelParameter(schema, key)));
}

/** Localize errors produced by the local model contract; preserve provider errors verbatim. */
export function localizeModelError(message: string, translate: (key: string) => string): string {
  if (message === 'Connect a BeatAPI API key before generating.') return translate('messages.providerKeyRequired');
  if (/images cannot be combined with video or audio references/i.test(message)) return translate('messages.mixedModelReferences');
  if (/Kling 4 frame mode is not yet supported/i.test(message)) return translate('messages.kling4Frames');
  if (/does not support first or last frame mode; use reference images instead/i.test(message)) return translate('messages.frameModeUnsupported');
  if (/PixVerse V7 requires at least one reference image or video/i.test(message)) return translate('messages.referenceMediaRequired');
  if (/always generates audio; wmSound false is not accepted/i.test(message)) return translate('messages.audioAlwaysEnabled');
  if (/^Unsupported (aspect_ratio|wmDuration|wmOutputQuality|mode|quality|task_type|output_format) for model /i.test(message)) return translate('messages.unsupportedModelParameter');
  if (/Qwen Image 2\.1 seed must not exceed/i.test(message)) return translate('messages.invalidQwenSeed');
  if (/seed must be between /i.test(message)) return translate('messages.invalidModelSeed');
  if (/MiniMax H3 2K supports durations up to 15 seconds/i.test(message)) return translate('messages.minimax2kDurationLimit');
  if (/aspect_ratio "adaptive" requires at least one reference video/i.test(message)) return translate('messages.adaptiveRequiresVideo');
  if (/reference_videos require at least one image in reference_images/i.test(message)) return translate('messages.videoRefRequiresImage');
  return message;
}

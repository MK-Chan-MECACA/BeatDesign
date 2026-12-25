import { z } from 'zod';

/** Validated model settings that have no dedicated Composer control. */
export const extendedModelParameterShape = {
  wmSound: z.boolean().optional(),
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
};

export const extendedModelParametersSchema = z
  .object(extendedModelParameterShape)
  .strict();

export type ExtendedModelParameters = z.infer<
  typeof extendedModelParametersSchema
>;

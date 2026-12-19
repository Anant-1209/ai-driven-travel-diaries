import { z } from 'zod';

export const placesSearchSchema = z.object({
  body: z.object({
    destination: z
      .string()
      .trim()
      .min(2, 'Destination must be at least 2 characters')
      .max(100, 'Destination must be at most 100 characters'),
  }),
});

export const placeDetailsSchema = z.object({
  query: z.object({
    name: z.string().trim().min(2).max(120),
    destination: z.string().trim().min(2).max(100).optional(),
  }),
});

export const placeDetailsBatchSchema = z.object({
  body: z.object({
    names: z.array(z.string().trim().min(2).max(120)).min(1).max(8),
    destination: z.string().trim().min(2).max(100).optional(),
  }),
});

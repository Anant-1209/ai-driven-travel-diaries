import { z } from 'zod';
import { objectId } from './trip.validation.js';
import { ADVISORY_CATEGORIES } from '../models/advisory.model.js';

const placeSlug = z.string().regex(/^[a-z0-9-]{1,100}$/, 'Invalid destination');

export const listAdvisoriesSchema = z.object({ query: z.object({ place: placeSlug }) });

export const createAdvisorySchema = z.object({
  body: z.object({
    placeSlug,
    category: z.enum(ADVISORY_CATEGORIES),
    message: z.string().trim().min(10, 'Please describe it in at least 10 characters').max(280),
  }),
});

export const advisoryIdSchema = z.object({ params: z.object({ id: objectId }) });

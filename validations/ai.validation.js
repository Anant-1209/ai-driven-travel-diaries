import { z } from 'zod';
import { travelerProfile } from './trip.validation.js';

export const INTERESTS = ['nature', 'heritage', 'food', 'adventure', 'spiritual', 'shopping', 'photography', 'offbeat'];

const text = (max, label) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);

export const planSchema = z.object({
  body: z.object({
    destination: text(100, 'Destination'),
    days: z.coerce.number().int().min(1, 'Days must be at least 1').max(14, 'Days must be at most 14'),
    budget: z.enum(['Budget', 'Moderate', 'Luxury']),
    ...travelerProfile,
    interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).optional(),
    origin: z.string().trim().max(80).optional(),
    mustSee: z.array(z.string().trim().min(2).max(80)).max(12).optional(),
  }),
});

export const reelSchema = z.object({
  body: z
    .object({
      url: z.string().trim().url('Enter a valid link').max(500).optional(),
      text: z.string().trim().max(3000, 'Caption is too long').optional(),
    })
    .refine((b) => b.url || (b.text && b.text.length >= 3), 'Paste the reel link or its caption'),
});

export const chatSchema = z.object({
  body: z.object({ message: text(1000, 'Message') }),
});

export const contentSchema = z.object({
  body: z.object({ content: text(20000, 'Content') }),
});

export const transitSchema = z.object({
  body: z.object({
    origin: z.string().trim().max(80).optional(),
    destination: text(150, 'Destination'),
    destinationState: z.string().trim().max(80).optional(),
  }),
});

export const discoverSchema = z.object({
  body: z.object({
    placeName: z.string().trim().min(2, 'Place name is too short').max(80, 'Place name is too long'),
  }),
});

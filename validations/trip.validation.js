import { z } from 'zod';
import { PRICE_ITEMS, TRAVELER_TYPES, PACES, EXPENSE_ITEMS, MAX_MEMBERS } from '../models/trip.model.js';

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const shareId = z.string().regex(/^[A-Za-z0-9_-]{6,20}$/, 'Invalid trip link');

export const travelerProfile = {
  travelers: z.enum(TRAVELER_TYPES).optional(),
  pace: z.enum(PACES).optional(),
  startDate: z.iso.date().optional(),
};

export const createTripSchema = z.object({
  body: z.object({
    title: z.string().trim().max(120).optional(),
    destination: z.string().trim().min(1, 'Destination is required').max(100),
    days: z.coerce.number().int().min(1).max(14),
    budget: z.enum(['Budget', 'Moderate', 'Luxury']),
    itinerary: z.string().min(1, 'Itinerary is required').max(30000),
    ...travelerProfile,
  }),
});

const tourStop = z.object({
  placeId: z.string().trim().min(1).max(120),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().max(240).default(''),
  type: z.string().trim().max(80).default(''),
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
  description: z.string().trim().max(1200).nullable().default(null),
  sourceUrl: z
    .string()
    .url()
    .max(500)
    .refine(
      (value) => /^https:\/\/([a-z0-9-]+\.)?wikipedia\.org\//i.test(value),
      'Description links must use Wikipedia'
    )
    .nullable()
    .default(null),
  descriptionSource: z.enum(['Wikipedia', 'Travel Diaries']).nullable().default(null),
  imageUrl: z
    .string()
    .url()
    .max(1000)
    .refine((value) => /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(value), 'Place images must use Wikimedia')
    .nullable()
    .default(null),
  imageSourceUrl: z
    .string()
    .url()
    .max(1000)
    .refine((value) => /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(value), 'Image credits must link to Wikimedia Commons')
    .nullable()
    .default(null),
});

export const createTourPackageSchema = z.object({
  body: z.object({
    destination: z.string().trim().min(2).max(100),
    days: z.coerce.number().int().min(1).max(14),
    budget: z.enum(['Budget', 'Moderate', 'Luxury']),
    stops: z
      .array(tourStop)
      .min(2, 'Select at least two places')
      .max(8, 'Select up to eight places')
      .refine((stops) => new Set(stops.map((stop) => stop.placeId)).size === stops.length, 'Choose each place only once'),
  }),
});

export const tourPackageSearchSchema = z.object({
  query: z.object({
    destination: z.string().trim().min(2).max(100),
  }),
});

export const updateTripSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    title: z.string().trim().min(1).max(120).optional(),
    isPublic: z.boolean().optional(),
    startDate: z.union([z.iso.date(), z.null()]).optional(),
    checklist: z
      .array(
        z.object({
          _id: objectId.optional(),
          text: z.string().trim().min(1).max(120),
          done: z.boolean(),
        })
      )
      .max(30, 'Up to 30 checklist items')
      .optional(),
  }),
});

export const feedbackSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    rating: z.number().int().min(1).max(5),
    transportEasy: z.boolean().optional(),
    dailySpendINR: z.number().int().min(0).max(200000).optional(),
    tip: z.string().trim().max(280).optional(),
    prices: z
      .array(
        z.object({
          item: z.enum(Object.keys(PRICE_ITEMS)),
          amountINR: z.number().int().min(1).max(500000),
        })
      )
      .max(Object.keys(PRICE_ITEMS).length)
      .refine((list) => new Set(list.map((p) => p.item)).size === list.length, 'Report each price only once')
      .optional(),
  }),
});

export const insightsSchema = z.object({
  query: z.object({ place: z.string().regex(/^[a-z0-9-]{1,100}$/, 'Invalid destination') }),
});

export const tripIdSchema = z.object({ params: z.object({ id: objectId }) });

const memberName = z.string().trim().min(1, 'Name is required').max(30, 'Names can be up to 30 characters');

export const membersSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ members: z.array(memberName).max(MAX_MEMBERS, `Up to ${MAX_MEMBERS} people per trip`) }),
});

export const expenseSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    item: z.enum(EXPENSE_ITEMS),
    label: z.string().trim().max(80).optional(),
    amountINR: z.number().positive('Amount must be more than 0').max(1000000),
    paidBy: memberName,
    splitAmong: z.array(memberName).max(MAX_MEMBERS).optional(),
  }),
});

export const expenseIdSchema = z.object({ params: z.object({ id: objectId, expenseId: objectId }) });

export const priceCheckSchema = z.object({
  query: z.object({
    place: z.string().regex(/^[a-z0-9-]{1,100}$/, 'Invalid destination'),
    item: z.enum(Object.keys(PRICE_ITEMS)),
    amount: z.coerce.number().positive().max(1000000),
  }),
});

export const shareIdSchema = z.object({ params: z.object({ shareId }) });

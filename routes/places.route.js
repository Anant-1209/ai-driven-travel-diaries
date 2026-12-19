import express from 'express';
import { asyncHandler as handle } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.middleware.js';
import { placesLimiter } from '../middlewares/rateLimiter.js';
import {
  placeDetailsBatchSchema,
  placeDetailsSchema,
  placesSearchSchema,
} from '../validations/places.validation.js';
import {
  discoverPlacesService,
  getPlaceDetailsBatchService,
  getPlaceDetailsService,
} from '../services/places.service.js';

const router = express.Router();

router.post(
  '/discover',
  placesLimiter,
  validate(placesSearchSchema),
  handle(async (req, res) => res.json(await discoverPlacesService(req.body)))
);

router.get(
  '/details',
  placesLimiter,
  validate(placeDetailsSchema),
  handle(async (req, res) => res.json(await getPlaceDetailsService(req.query)))
);

router.post(
  '/details/batch',
  placesLimiter,
  validate(placeDetailsBatchSchema),
  handle(async (req, res) => res.json(await getPlaceDetailsBatchService(req.body)))
);

export default router;

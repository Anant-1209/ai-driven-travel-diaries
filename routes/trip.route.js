import express from 'express';
import { verifyToken, optionalUser } from '../utils/verifyUser.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createTrip,
  createTourPackage,
  regenerateTourPackageItinerary,
  getMyTrips,
  searchTourPackages,
  getSharedTrip,
  updateTrip,
  deleteTrip,
  copyTrip,
  submitFeedback,
  getPlaceInsights,
} from '../controllers/trip.controller.js';
import {
  createTripSchema,
  createTourPackageSchema,
  tourPackageSearchSchema,
  updateTripSchema,
  tripIdSchema,
  shareIdSchema,
  feedbackSchema,
  insightsSchema,
  membersSchema,
  expenseSchema,
  expenseIdSchema,
  priceCheckSchema,
} from '../validations/trip.validation.js';
import { asyncHandler as handle } from '../utils/asyncHandler.js';
import {
  getExpensesService,
  setMembersService,
  addExpenseService,
  deleteExpenseService,
  priceCheckService,
} from '../services/expense.service.js';
import { placesLimiter } from '../middlewares/rateLimiter.js';

const router = express.Router();

router.post('/', verifyToken, validate(createTripSchema), createTrip);
router.get('/packages', validate(tourPackageSearchSchema), searchTourPackages);
router.post('/package', verifyToken, placesLimiter, validate(createTourPackageSchema), createTourPackage);
router.post(
  '/:id/regenerate-itinerary',
  verifyToken,
  placesLimiter,
  validate(tripIdSchema),
  regenerateTourPackageItinerary
);
router.get('/mine', verifyToken, getMyTrips);
router.get('/insights', validate(insightsSchema), getPlaceInsights);
router.get(
  '/price-check',
  validate(priceCheckSchema),
  handle(async (req, res) =>
    res.json(await priceCheckService(req.query.place, req.query.item, Number(req.query.amount)))
  )
);
router.get(
  '/:id/expenses',
  verifyToken,
  validate(tripIdSchema),
  handle(async (req, res) => res.json(await getExpensesService(req.params.id, req.user)))
);
router.put(
  '/:id/members',
  verifyToken,
  validate(membersSchema),
  handle(async (req, res) => res.json(await setMembersService(req.params.id, req.user, req.body.members)))
);
router.post(
  '/:id/expenses',
  verifyToken,
  validate(expenseSchema),
  handle(async (req, res) => res.status(201).json(await addExpenseService(req.params.id, req.user, req.body)))
);
router.delete(
  '/:id/expenses/:expenseId',
  verifyToken,
  validate(expenseIdSchema),
  handle(async (req, res) => res.json(await deleteExpenseService(req.params.id, req.user, req.params.expenseId)))
);
router.get('/s/:shareId', validate(shareIdSchema), optionalUser, getSharedTrip);
router.post('/s/:shareId/copy', validate(shareIdSchema), verifyToken, copyTrip);
router.patch('/:id', verifyToken, validate(updateTripSchema), updateTrip);
router.post('/:id/feedback', verifyToken, validate(feedbackSchema), submitFeedback);
router.delete('/:id', verifyToken, validate(tripIdSchema), deleteTrip);

export default router;

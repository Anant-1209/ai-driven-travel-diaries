import {
  createTripService,
  createTourPackageService,
  regenerateTourPackageItineraryService,
  getMyTripsService,
  searchTourPackagesService,
  getSharedTripService,
  updateTripService,
  deleteTripService,
  copyTripService,
  submitFeedbackService,
  getPlaceInsightsService,
} from '../services/trip.service.js';
import { asyncHandler as handle } from '../utils/asyncHandler.js';

export const createTrip = handle(async (req, res) => {
  res.status(201).json(await createTripService(req.user.id, req.body));
});

export const createTourPackage = handle(async (req, res) => {
  res.status(201).json(await createTourPackageService(req.user.id, req.body));
});

export const regenerateTourPackageItinerary = handle(async (req, res) => {
  res.status(200).json(await regenerateTourPackageItineraryService(req.params.id, req.user));
});

export const searchTourPackages = handle(async (req, res) => {
  res.status(200).json(await searchTourPackagesService(req.query.destination));
});

export const getMyTrips = handle(async (req, res) => {
  res.status(200).json(await getMyTripsService(req.user.id));
});

export const getSharedTrip = handle(async (req, res) => {
  res.status(200).json(await getSharedTripService(req.params.shareId, req.user));
});

export const updateTrip = handle(async (req, res) => {
  res.status(200).json(await updateTripService(req.params.id, req.user, req.body));
});

export const deleteTrip = handle(async (req, res) => {
  await deleteTripService(req.params.id, req.user);
  res.status(200).json({ success: true });
});

export const copyTrip = handle(async (req, res) => {
  res.status(201).json(await copyTripService(req.params.shareId, req.user.id));
});

export const submitFeedback = handle(async (req, res) => {
  res.status(200).json(await submitFeedbackService(req.params.id, req.user, req.body));
});

export const getPlaceInsights = handle(async (req, res) => {
  res.status(200).json(await getPlaceInsightsService(req.query.place));
});

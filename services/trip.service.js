import crypto from 'crypto';
import Trip, { PRICE_ITEMS, checklistFor } from '../models/trip.model.js';
import Post from '../models/post.model.js';
import Comment from '../models/comment.model.js';
import { errorHandler } from '../utils/error.js';
import { escapeRegex } from '../utils/sanitize.js';
import { checkToxicityService, generateSelectedStopsItineraryService } from './ai.service.js';
import { getSelectedRouteService } from './places.service.js';

const newShareId = () => crypto.randomBytes(6).toString('base64url');

// Finds our destination guide for free text like "Pahalgam" or "pahalgam, kashmir".
export const findPlace = async (destination, fields = 'slug') => {
  const slug = destination.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const firstPart = destination.split(',')[0].trim();
  return Post.findOne({
    $or: [{ slug }, { title: { $regex: `^${escapeRegex(firstPart)}\\b`, $options: 'i' } }],
  })
    .select(fields)
    .lean();
};

// Links a trip to an existing destination guide so travelers' data can show on that page.
const findPlaceSlug = async (destination) => (await findPlace(destination))?.slug ?? null;

export const getOwnedTrip = async (tripId, user) => {
  const trip = await Trip.findById(tripId);
  if (!trip) throw errorHandler(404, 'Trip not found');
  if (String(trip.userId) !== user.id && !user.isAdmin) {
    throw errorHandler(403, 'You can only change your own trips');
  }
  return trip;
};

const MAX_TRIPS_PER_USER = 200;

const ensureTripQuota = async (userId) => {
  if ((await Trip.countDocuments({ userId })) >= MAX_TRIPS_PER_USER) {
    throw errorHandler(400, `You can save up to ${MAX_TRIPS_PER_USER} trips. Delete an old trip to save a new one.`);
  }
};

export const createTripService = async (userId, data) => {
  await ensureTripQuota(userId);
  return Trip.create({
    userId,
    shareId: newShareId(),
    title: data.title?.trim() || `${data.days} days in ${data.destination.trim()}`,
    destination: data.destination.trim(),
    days: data.days,
    budget: data.budget,
    travelers: data.travelers ?? null,
    pace: data.pace ?? null,
    startDate: data.startDate ?? null,
    checklist: checklistFor(data.travelers),
    itinerary: data.itinerary,
    placeSlug: await findPlaceSlug(data.destination),
  });
};

export const createTourPackageService = async (userId, data) => {
  await ensureTripQuota(userId);
  const route = await getSelectedRouteService(data.destination, data.stops);
  const itinerary = await generateSelectedStopsItineraryService({
    destination: data.destination,
    days: data.days,
    budget: data.budget,
    stops: data.stops,
    route,
  });
  const destination = data.destination.trim();

  return Trip.create({
    userId,
    shareId: newShareId(),
    title: `${data.days} day tour: ${destination}`.slice(0, 120),
    destination,
    days: data.days,
    budget: data.budget,
    itinerary,
    isPublic: true,
    isTourPackage: true,
    stops: data.stops,
    routeDistanceKm: route.distanceKm,
    routeDurationMinutes: route.durationMinutes,
    checklist: checklistFor(null),
    placeSlug: await findPlaceSlug(destination),
  });
};

export const regenerateTourPackageItineraryService = async (tripId, user) => {
  const trip = await getOwnedTrip(tripId, user);
  if (!trip.isTourPackage) {
    throw errorHandler(400, 'Only community tour packages can refresh their generated itinerary.');
  }

  trip.itinerary = await generateSelectedStopsItineraryService({
    destination: trip.destination,
    days: trip.days,
    budget: trip.budget,
    stops: trip.stops,
    route: {
      distanceKm: trip.routeDistanceKm,
      durationMinutes: trip.routeDurationMinutes,
    },
  });
  await trip.save();
  return { itinerary: trip.itinerary };
};

export const searchTourPackagesService = async (destination) => {
  const firstPart = destination.split(',')[0].trim();
  const expression = `^${escapeRegex(firstPart)}(?:$|[,\\s])`;
  const packages = await Trip.find({
    isTourPackage: true,
    isPublic: true,
    $or: [
      { destination: { $regex: expression, $options: 'i' } },
      { 'stops.name': { $regex: expression, $options: 'i' } },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .select('shareId title destination days budget stops routeDistanceKm routeDurationMinutes createdAt userId')
    .populate('userId', 'username')
    .lean();

  return packages.map((tourPackage) => ({
    ...tourPackage,
    creator: tourPackage.userId?.username || 'Travel Diaries traveler',
    userId: undefined,
    stops: tourPackage.stops.map(({ name, type }) => ({ name, type })),
  }));
};

export const getMyTripsService = (userId) =>
  Trip.find({ userId }).sort({ updatedAt: -1 }).select('-itinerary -expenses').lean();

export const getSharedTripService = async (shareId, viewer) => {
  const trip = await Trip.findOne({ shareId }).populate('userId', 'username profilePicture').lean();
  const ownerId = trip?.userId?._id ? String(trip.userId._id) : null;
  const isOwner = Boolean(viewer && ownerId === viewer.id);
  if (!trip || (!trip.isPublic && !isOwner)) throw errorHandler(404, 'Trip not found');
  const guide = trip.placeSlug ? await Post.findOne({ slug: trip.placeSlug }).select('image').lean() : null;
  const view = { ...trip, owner: trip.userId, userId: ownerId, isOwner, destinationImage: guide?.image || null };
  if (!isOwner) {
    // Travel dates reveal when someone is away from home; keep them, the checklist and money private.
    delete view.startDate;
    delete view.checklist;
    delete view.members;
    delete view.expenses;
  }
  return view;
};

export const updateTripService = async (tripId, user, changes) => {
  const trip = await getOwnedTrip(tripId, user);
  for (const key of ['title', 'isPublic', 'startDate', 'checklist']) {
    if (changes[key] !== undefined) trip[key] = changes[key];
  }
  await trip.save();
  return trip;
};

export const submitFeedbackService = async (tripId, user, feedback) => {
  const trip = await Trip.findById(tripId);
  if (!trip || String(trip.userId) !== user.id) throw errorHandler(404, 'Trip not found');
  if (feedback.tip && (await checkToxicityService(feedback.tip)) === 'TOXIC') {
    throw errorHandler(400, 'Your tip was flagged as inappropriate. Please rephrase it.');
  }
  if (!trip.placeSlug) trip.placeSlug = await findPlaceSlug(trip.destination);
  trip.status = 'completed';
  trip.feedback = { ...feedback, submittedAt: new Date() };
  await trip.save();
  return trip;
};

const median = (sorted) => {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

// A price range is only shown once enough travelers reported it, so one person can't set "the" price.
export const MIN_PRICE_REPORTS = 3;
const PRICE_WINDOW_DAYS = 365;

const fairPricesFrom = (trips) => {
  const cutoff = Date.now() - PRICE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const recent = trips.filter((t) => new Date(t.feedback.submittedAt).getTime() >= cutoff);
  return Object.entries(PRICE_ITEMS)
    .map(([item, label]) => {
      const amounts = recent
        .flatMap((t) => (t.feedback.prices || []).filter((p) => p.item === item).map((p) => p.amountINR))
        .sort((a, b) => a - b);
      if (amounts.length < MIN_PRICE_REPORTS) return null;
      // Drop the top and bottom 10% so a single typo or tourist-trap price doesn't stretch the range.
      const cut = Math.floor(amounts.length * 0.1);
      const core = amounts.slice(cut, amounts.length - cut);
      const latest = recent
        .filter((t) => (t.feedback.prices || []).some((p) => p.item === item))
        .reduce((max, t) => Math.max(max, new Date(t.feedback.submittedAt).getTime()), 0);
      return {
        item,
        label,
        reports: amounts.length,
        low: core[0],
        high: core[core.length - 1],
        typical: median(core),
        lastReportedAt: new Date(latest),
      };
    })
    .filter(Boolean);
};

export const getPlaceInsightsService = async (placeSlug) => {
  const place = await Post.findOne({ slug: placeSlug }).select('title').lean();
  const placeName = place?.title.split(':')[0].split(',')[0].trim();
  const placeFilter = placeName
    ? {
        $or: [
          { placeSlug },
          {
            placeSlug: null,
            destination: { $regex: `^${escapeRegex(placeName)}(?:$|[,\\s])`, $options: 'i' },
          },
        ],
      }
    : { placeSlug };
  const recent = await Trip.find({
    ...placeFilter,
    status: 'completed',
    'feedback.rating': { $exists: true },
  })
    .sort({ 'feedback.submittedAt': -1 })
    .limit(500)
    .populate('userId', 'username')
    .lean();
  // One vote per traveler (their latest), so nobody can skew a place by saving many trips.
  const seen = new Set();
  const trips = recent
    .filter((t) => {
      const owner = String(t.userId?._id ?? t.userId);
      if (seen.has(owner)) return false;
      seen.add(owner);
      return true;
    })
    .slice(0, 200);
  const comments = place
    ? await Comment.find({ postId: String(place._id) }).sort({ createdAt: -1 }).limit(500).select('userId rating createdAt').lean()
    : [];
  const reportsByTraveler = new Map();
  for (const comment of comments) {
    const owner = String(comment.userId);
    if (!reportsByTraveler.has(owner)) {
      reportsByTraveler.set(owner, { rating: comment.rating, submittedAt: comment.createdAt });
    }
  }
  for (const trip of trips) {
    const owner = String(trip.userId?._id ?? trip.userId);
    const existing = reportsByTraveler.get(owner);
    if (!existing || new Date(trip.feedback.submittedAt) > new Date(existing.submittedAt)) {
      reportsByTraveler.set(owner, {
        rating: trip.feedback.rating,
        submittedAt: trip.feedback.submittedAt,
      });
    }
  }
  const reports = [...reportsByTraveler.values()]
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
    .slice(0, 200);
  if (reports.length === 0) return { count: 0 };

  const ratings = reports.map((report) => report.rating);
  const spends = trips
    .map((t) => t.feedback.dailySpendINR)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const transport = trips.map((t) => t.feedback.transportEasy).filter((v) => typeof v === 'boolean');

  return {
    count: reports.length,
    avgRating: Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10,
    medianDailySpendINR: spends.length ? median(spends) : null,
    transportEasyPercent: transport.length
      ? Math.round((100 * transport.filter(Boolean).length) / transport.length)
      : null,
    fairPrices: fairPricesFrom(trips),
    // Stats include everyone, but named tips only come from trips their owners made public.
    tips: trips
      .filter((t) => t.isPublic && t.feedback.tip && t.userId)
      .slice(0, 5)
      .map((t) => ({
        tip: t.feedback.tip,
        rating: t.feedback.rating,
        budget: t.budget,
        username: t.userId.username,
        date: t.feedback.submittedAt,
      })),
  };
};

export const deleteTripService = async (tripId, user) => {
  const trip = await getOwnedTrip(tripId, user);
  await trip.deleteOne();
};

export const copyTripService = async (shareId, userId) => {
  const source = await Trip.findOne({ shareId, isPublic: true });
  if (!source) throw errorHandler(404, 'Trip not found');
  await ensureTripQuota(userId);
  const copy = await Trip.create({
    userId,
    shareId: newShareId(),
    title: `${source.title} (my copy)`.slice(0, 120),
    destination: source.destination,
    days: source.days,
    budget: source.budget,
    travelers: source.travelers,
    pace: source.pace,
    checklist: checklistFor(source.travelers),
    itinerary: source.itinerary,
    placeSlug: source.placeSlug,
    copiedFrom: source.shareId,
    stops: source.stops,
    routeDistanceKm: source.routeDistanceKm,
    routeDurationMinutes: source.routeDurationMinutes,
  });
  await Trip.updateOne({ _id: source._id }, { $inc: { copies: 1 } });
  return copy;
};

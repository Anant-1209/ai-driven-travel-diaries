import { findPlace, getPlaceInsightsService } from './trip.service.js';
import { listAdvisoriesService } from './advisory.service.js';
import { seasonCheck } from '../utils/season.js';

const PLACE_FIELDS = 'slug title source bestSeason permits nearestHubs budgetINR waypoints updatedAt';

// Facts come from our database and recent traveler reports, never from the AI.
export const getPlanFactsService = async ({ destination, startDate }, viewer) => {
  const place = await findPlace(destination, PLACE_FIELDS);
  if (!place) return { place: null, season: null, advisories: [], insights: null };

  const [insights, advisories] = await Promise.all([
    getPlaceInsightsService(place.slug),
    listAdvisoriesService(place.slug, viewer),
  ]);

  return {
    place: {
      slug: place.slug,
      title: place.title,
      source: place.source,
      bestSeason: place.bestSeason,
      permits: place.permits,
      nearestHubs: place.nearestHubs,
      budgetINR: place.budgetINR,
      stops: (place.waypoints || []).slice(0, 15).map(({ name, day, transport }) => ({ name, day, transport })),
      updatedAt: place.updatedAt,
    },
    season: seasonCheck(place.bestSeason, startDate),
    advisories,
    insights: insights.count
      ? {
          reports: insights.count,
          avgRating: insights.avgRating,
          medianDailySpendINR: insights.medianDailySpendINR,
          transportEasyPercent: insights.transportEasyPercent,
          fairPrices: insights.fairPrices,
        }
      : null,
  };
};

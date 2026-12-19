import { createHash } from 'node:crypto';
import NodeCache from 'node-cache';
import { logger } from '../utils/logger.js';
import { errorHandler } from '../utils/error.js';
import { getCuratedPlaces, getDistanceKm } from './curatedPlaces.js';

const GEOAPIFY_GEOCODE_URL = 'https://api.geoapify.com/v1/geocode/search';
const GEOAPIFY_PLACES_URL = 'https://api.geoapify.com/v2/places';
const GEOAPIFY_ROUTING_URL = 'https://api.geoapify.com/v1/routing';
const PROVIDER_RESULT_LIMIT = 500;
const MAX_RECOMMENDED_PLACES = 12;
const MAX_NEARBY_PLACES = 8;
const MAX_WIDER_PLACES = 8;
const DESTINATION_RADIUS_KM = 25;
const DISCOVERY_RADIUS_METERS = 50000;
const NEARBY_RADIUS_KM = 100;
const MAX_NEARBY_STATIONS = 5;
const PROVIDER_REQUEST_TIMEOUT_MS = 30000;
const PLACE_DETAILS_CACHE_TTL_SECONDS = 24 * 60 * 60;
const placeDetailsCache = new NodeCache({ checkperiod: 3600, maxKeys: 3000 });
const placeDetailsInFlight = new Map();
const DEFAULT_CATEGORIES = [
  'tourism.attraction',
  'tourism.sights',
  'religion.place_of_worship',
  'natural',
  'leisure.park',
];
const normalizeName = (name) =>
  name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compactPlaceId = (id) => `geoapify:${createHash('sha256').update(id).digest('hex')}`;

const categoryDepth = (categories = []) =>
  Math.max(0, ...categories.map((category) => category.split('.').length));

const describeCategories = (categories = []) => {
  const deepest = categories.reduce(
    (best, category) => (category.split('.').length > best.split('.').length ? category : best),
    ''
  );
  return deepest
    .split('.')
    .slice(1)
    .map((part) => part.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()))
    .join(' · ');
};

const placePriority = (place) => {
  const categorySet = new Set(place.categories);
  const isRecognizableLandmark =
    /\b(fort|palace|museum|monastery|satra|national park|sanctuary|waterfall|cave|jyotirlinga)\b/i.test(
      place.name
    );
  const isWellKnownPlace =
      /\b(dagdusheth|kasba ganpati|shaniwar wada|nageshwar (jyotirlinga|temple)|nageswara|dwarkadhish|rukmini devi|somnath|ajanta|ellora|gateway of india|taj mahal)\b/i.test(
      place.name
    );
  return (
      (place.curatedDescription ? 2000 : 0) +
      (/\bdagdusheth\b/i.test(place.name) ? 20000 : isWellKnownPlace ? 10000 : 0) +
    (isRecognizableLandmark ? 100 : 0) +
    (place.popularity || 0) * 1000 +
    (categorySet.has('tourism.sights') ? 40 : 0) +
    (categorySet.has('tourism.sights.archaeological_site') ? 15 : 0) +
    (categorySet.has('tourism.attraction') ? 20 : 0) +
    Math.min(categoryDepth(place.categories), 6)
  );
};

const isRecommendedPlace = (place) => {
  const categorySet = new Set(place.categories);
  const hasTourismCategory = [
    'tourism.attraction',
    'tourism.sights',
  ].some((category) => categorySet.has(category));
  const isRecognizableLandmark =
    /\b(fort|palace|museum|monastery|satra|national park|sanctuary|waterfall|cave|jyotirlinga|dagdusheth|kasba ganpati|shaniwar wada|nageshwar (jyotirlinga|temple)|nageswara|dwarkadhish|rukmini devi|somnath|ajanta|ellora|gateway of india|taj mahal)\b/i.test(
      place.name
    );

  return (
    Boolean(place.curatedDescription) ||
    isRecognizableLandmark ||
    (hasTourismCategory && Number.isFinite(place.popularity))
  );
};

const fetchJson = async (url, options, providerAction, { allowUnreachableRoute = false } = {}) => {
  const actionLabel = {
    'route calculation': 'Route calculation',
    'place description': 'Place description lookup',
    'place image': 'Place image lookup',
  }[providerAction] || 'Place discovery';
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS) });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError' || error.code === 'ETIMEDOUT') {
      throw errorHandler(504, `${actionLabel} took too long to respond. Please try again.`);
    }
    logger.warn(`${providerAction} request failed`, { error: error.message });
    throw errorHandler(502, `${actionLabel} is temporarily unavailable. Please try again.`);
  }

  if (!response.ok) {
    if (allowUnreachableRoute && response.status === 400) {
      const error = await response.json().catch(() => null);
      if (/No path could be found for input|No suitable edges near location/i.test(error?.message || '')) {
        return { unreachable: true };
      }
    }
    logger.warn(`${providerAction} returned an unsuccessful response`, {
      status: response.status,
    });
    throw errorHandler(502, `${actionLabel} is temporarily unavailable. Please try again.`);
  }

  try {
    return await response.json();
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError' || error.code === 'ETIMEDOUT') {
      throw errorHandler(504, `${actionLabel} took too long to respond. Please try again.`);
    }
    logger.warn(`${providerAction} returned invalid JSON`, { error: error.message });
    throw errorHandler(502, `${actionLabel} returned an invalid response. Please try again.`);
  }
};

const geocodeDestination = async (destination, apiKey) => {
  const url = new URL(GEOAPIFY_GEOCODE_URL);
  url.searchParams.set('text', destination);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');
  url.searchParams.set('bias', 'countrycode:in');
  url.searchParams.set('apiKey', apiKey);

  const data = await fetchJson(url, {}, 'geocoding');
  const place = data.results?.[0];
  if (!place?.place_id || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) {
    throw errorHandler(404, `Could not find a map area for "${destination}". Try a city, district, or state name.`);
  }

  return place;
};

const searchPlaces = async (area, categories, apiKey) => {
  const url = new URL(GEOAPIFY_PLACES_URL);
  const data = await fetchJson(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify({
      categories,
      filter: { type: 'circle', lon: area.lon, lat: area.lat, radius: DISCOVERY_RADIUS_METERS },
      limit: PROVIDER_RESULT_LIMIT,
      lang: 'en',
    }),
  }, 'places search');

  return (Array.isArray(data.features) ? data.features : [])
    .filter(
      (feature) =>
        feature?.properties?.place_id &&
        typeof feature.properties.name === 'string' &&
        feature.properties.name.trim()
    )
    .map((feature) => {
      const { properties } = feature;
      const categories = Array.isArray(properties.categories) ? properties.categories : [];
      const isTrainStation = categories.includes('public_transport.train');
      const name =
        isTrainStation && !/\b(railway|train)\s+station\b/i.test(properties.name)
          ? `${properties.name} Railway Station`
          : properties.name;
      return {
        id: compactPlaceId(properties.place_id),
        name,
        address: properties.formatted || properties.address_line2 || '',
        categories,
        type: describeCategories(categories),
        popularity: Number.isFinite(properties.rank?.popularity) ? properties.rank.popularity : null,
        lat: properties.lat,
        lon: properties.lon,
        distanceKm: Number.isFinite(properties.lat) && Number.isFinite(properties.lon)
          ? Math.round(getDistanceKm(area.lat, area.lon, properties.lat, properties.lon) * 10) / 10
          : null,
      };
    });
};

export const discoverPlacesService = async ({ destination }) => {
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!apiKey) {
    throw errorHandler(
      503,
      'Place discovery is not configured. Add GEOAPIFY_API_KEY to the server environment and restart the API.'
    );
  }

  const area = await geocodeDestination(destination, apiKey);
  const [places, stations] = await Promise.all([
    searchPlaces(area, DEFAULT_CATEGORIES, apiKey),
    searchPlaces(area, ['public_transport.train'], apiKey),
  ]);
  const uniquePlaces = new Map();
  for (const place of getCuratedPlaces(destination, area)) {
    uniquePlaces.set(normalizeName(place.name), place);
  }
  for (const place of places.filter((place) => !place.categories.includes('public_transport.train'))) {
    const key = normalizeName(place.name);
    if (!key) continue;
    const existing = uniquePlaces.get(key);
    if (!existing) {
      uniquePlaces.set(key, { ...place, source: 'Geoapify' });
      continue;
    }

    const mergedCategories = [...new Set([...existing.categories, ...place.categories])];
    const preferred = categoryDepth(place.categories) > categoryDepth(existing.categories)
      ? { ...place, curatedDescription: existing.curatedDescription }
      : existing;
    uniquePlaces.set(key, {
      ...preferred,
      categories: mergedCategories,
      source: existing.curatedDescription ? 'Geoapify + Travel Diaries curated' : 'Geoapify',
    });
  }
  const prioritizedPlaces = [...uniquePlaces.values()]
    .filter(isRecommendedPlace)
    .sort(
      (left, right) =>
        placePriority(right) - placePriority(left) ||
        (left.distanceKm ?? Infinity) - (right.distanceKm ?? Infinity) ||
        left.name.localeCompare(right.name)
    );
  const inDestination = prioritizedPlaces
    .filter((place) => place.distanceKm == null || place.distanceKm <= DESTINATION_RADIUS_KM)
    .slice(0, MAX_RECOMMENDED_PLACES);
  const nearby = prioritizedPlaces
    .filter((place) => place.distanceKm > DESTINATION_RADIUS_KM && place.distanceKm <= NEARBY_RADIUS_KM)
    .slice(0, MAX_NEARBY_PLACES);
  const wider = prioritizedPlaces
    .filter((place) => place.distanceKm > NEARBY_RADIUS_KM)
    .slice(0, MAX_WIDER_PLACES);
  const nearbyStations = [...new Map(
    stations.map((station) => [normalizeName(station.name), station])
  ).values()]
    .sort((left, right) => (left.distanceKm ?? Infinity) - (right.distanceKm ?? Infinity))
    .slice(0, MAX_NEARBY_STATIONS);

  return {
    destination,
    places: inDestination,
    nearby,
    wider,
    stations: nearbyStations,
    rankingNote: 'Geoapify popularity is a ranking signal, not verified visitor counts. Curated must-sees are labeled by source.',
    attribution: 'Geoapify · Map data © OpenStreetMap contributors',
  };
};

const getCommonsImage = async (name, destination) => {
  const searchTerms = [name, destination].filter(Boolean).join(' ');
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', `filetype:bitmap "${searchTerms}"`);
  url.searchParams.set('gsrnamespace', '6');
  url.searchParams.set('gsrlimit', '5');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url');
  url.searchParams.set('iiurlwidth', '1000');
  url.searchParams.set('format', 'json');

  const data = await fetchJson(
    url,
    { headers: { 'User-Agent': 'TravelDiaries/1.0 (https://traveldiaries.live)' } },
    'place image'
  );
  const expectedPlaceWords = normalizeName(name).split(' ').filter((word) => word.length > 2);
  const expectedDestinationWords = normalizeName(destination).split(' ').filter((word) => word.length > 2);
  const candidate = Object.values(data.query?.pages || [])
    .map((page) => {
      const titleWords = new Set(normalizeName((page.title || '').replace(/^File:/i, '')).split(' '));
      const placeMatches = expectedPlaceWords.filter((word) => titleWords.has(word)).length;
      const destinationMatches = expectedDestinationWords.filter((word) => titleWords.has(word)).length;
      return {
        page,
        placeScore: expectedPlaceWords.length ? placeMatches / expectedPlaceWords.length : 0,
        destinationMatches,
      };
    })
    .filter(({ page, placeScore, destinationMatches }) =>
      page.imageinfo?.[0]?.thumburl &&
      placeScore >= 0.6 &&
      (!expectedDestinationWords.length || destinationMatches > 0)
    )
    .sort((left, right) => right.placeScore - left.placeScore || right.destinationMatches - left.destinationMatches)[0];

  const image = candidate?.page.imageinfo?.[0];
  if (!image?.thumburl || !image.descriptionurl) return null;
  return {
    imageUrl: image.thumburl,
    imageSourceUrl: image.descriptionurl,
  };
};

const lookupPlaceDetails = async ({ name, destination }) => {
  const searchName = name.split(/\s[-–—]\s/, 1)[0].trim();
  const expectedWords = new Set(normalizeName(searchName).split(' ').filter(Boolean));
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('list', 'search');
  url.searchParams.set('srsearch', searchName);
  url.searchParams.set('srlimit', '5');
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');

  try {
    const data = await fetchJson(
      url,
      { headers: { 'User-Agent': 'TravelDiaries/1.0 (https://traveldiaries.live)' } },
      'place description'
    );
    const candidate = (data.query?.search || [])
      .map((result, index) => {
        const title = typeof result.title === 'string' ? result.title : '';
        const titleWords = new Set(normalizeName(title).split(' ').filter(Boolean));
        const overlap = [...expectedWords].filter((word) => titleWords.has(word)).length;
        return {
          title,
          index,
          score: expectedWords.size ? overlap / expectedWords.size : 0,
          exact: normalizeName(title) === normalizeName(searchName),
        };
      })
      .filter((result) => result.title)
      .sort((left, right) => Number(right.exact) - Number(left.exact) || right.score - left.score || left.index - right.index)
      .find((result) => result.exact || result.score >= 0.6);
    const title = candidate?.title;
    let summary = null;
    if (title) {
      const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
      summary = await fetchJson(
        summaryUrl,
        { headers: { 'User-Agent': 'TravelDiaries/1.0 (https://traveldiaries.live)' } },
        'place description'
      );
    }

    const originalImage = summary?.originalimage?.source;
    const imageFilename = typeof originalImage === 'string'
      ? decodeURIComponent(new URL(originalImage).pathname.split('/').pop())
      : null;
    let imageUrl = typeof summary?.thumbnail?.source === 'string' && imageFilename
      ? summary.thumbnail.source
      : null;
    let imageSourceUrl = imageFilename
      ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(imageFilename).replace(/%20/g, '_')}`
      : null;

    if (!imageUrl) {
      try {
        const commonsImage = await getCommonsImage(searchName, destination);
        imageUrl = commonsImage?.imageUrl || null;
        imageSourceUrl = commonsImage?.imageSourceUrl || null;
      } catch (error) {
        logger.warn('Place image lookup failed', { place: name, message: error.message });
      }
    }

    return {
      description: typeof summary?.extract === 'string' ? summary.extract.slice(0, 1200) : null,
      sourceUrl: summary?.content_urls?.desktop?.page || null,
      source: summary ? 'Wikipedia' : null,
      imageUrl,
      imageSourceUrl,
    };
  } catch (error) {
    logger.warn('Place description lookup failed', { place: name, message: error.message });
    return { description: null, sourceUrl: null, source: null, imageUrl: null, imageSourceUrl: null };
  }
};

export const getPlaceDetailsService = async ({ name, destination = '' }) => {
  const searchName = name.split(/\s[-–—]\s/, 1)[0].trim();
  const cacheKey = normalizeName(`${searchName} ${destination}`);
  const cached = placeDetailsCache.get(cacheKey);
  if (cached) return cached;

  if (!placeDetailsInFlight.has(cacheKey)) {
    const lookup = lookupPlaceDetails({ name, destination })
      .then((details) => {
        if (details.description || details.sourceUrl || details.imageUrl) {
          placeDetailsCache.set(cacheKey, details, PLACE_DETAILS_CACHE_TTL_SECONDS);
        }
        return details;
      })
      .finally(() => placeDetailsInFlight.delete(cacheKey));
    placeDetailsInFlight.set(cacheKey, lookup);
  }
  return placeDetailsInFlight.get(cacheKey);
};

export const getPlaceDetailsBatchService = async ({ names, destination = '' }) =>
  Promise.all(
    names.map(async (name) => ({
      name,
      ...(await getPlaceDetailsService({ name, destination })),
    }))
  );

export const getSelectedRouteService = async (destination, stops) => {
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!apiKey) {
    throw errorHandler(
      503,
      'Route estimates are not configured. Add GEOAPIFY_API_KEY to the server environment and restart the API.'
    );
  }

  const origin = await geocodeDestination(destination, apiKey);
  const waypoints = [
    `${origin.lat},${origin.lon}`,
    ...stops.map((stop) => `${stop.lat},${stop.lon}`),
  ].join('|');
  const url = new URL(GEOAPIFY_ROUTING_URL);
  url.searchParams.set('waypoints', waypoints);
  url.searchParams.set('mode', 'drive');
  url.searchParams.set('intermediate_waypoint_mode', 'stopover');
  url.searchParams.set('format', 'json');
  url.searchParams.set('apiKey', apiKey);
  const data = await fetchJson(url, {}, 'route calculation', { allowUnreachableRoute: true });
  if (data.unreachable) {
    logger.info('Geoapify could not connect all selected places by road');
    return { distanceKm: null, durationMinutes: null };
  }
  const route = data.features?.[0]?.properties || data.results?.[0];
  if (!Number.isFinite(route?.distance) || !Number.isFinite(route?.time)) {
    logger.warn('Geoapify route calculation returned no route metrics');
    throw errorHandler(502, 'A driving route could not be calculated for the selected places.');
  }

  return {
    distanceKm: Math.round((route.distance / 1000) * 10) / 10,
    durationMinutes: Math.round(route.time / 60),
  };
};

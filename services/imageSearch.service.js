import https from 'https';
import NodeCache from 'node-cache';
import { logger } from '../utils/logger.js';

// Cache images in memory for 24 hours
const imageCache = new NodeCache({ stdTTL: 86400, checkperiod: 3600, maxKeys: 3000 });

// Words that indicate a portrait, person, food, or non-scenic entity rather than a landscape / landmark
const BANNED_PERSON_KEYWORDS = [
  'portrait',
  'face',
  'person',
  'self-portrait',
  'drawing',
  'painting',
  'shiba',
  'artist',
  'actor',
  'actress',
  'politician',
  'ruler',
  'monk',
  'painter',
  'biography',
  'author',
  'musician',
  'headshot',
  'statue_of_person',
  'cuisine',
  'dish',
  'recipe',
  'food',
  'curry',
  'waazwan',
  'wazwan',
  'kashmiri_cuisine',
  'biryani',
  'snack',
  'flag',
  'coat_of_arms',
  'locator_map',
  'symbol',
  'logo',
  'stamp',
  'diagram',
];

/**
 * Clean a landmark name by removing parentheticals, secondary clauses, and noise words.
 */
function cleanLandmarkQuery(landmarkName, destinationName = '') {
  if (!landmarkName || typeof landmarkName !== 'string') return destinationName || '';
  
  // Remove parentheticals like (Historic Center & Arrival), (Scenic Viewpoint), etc.
  let cleaned = landmarkName.replace(/\(.*?\)/g, '').replace(/\[.*?\]/g, '').trim();

  // If there's an '&' or '/', try taking the first major landmark name
  if (cleaned.includes('&')) {
    const parts = cleaned.split('&').map(p => p.trim()).filter(Boolean);
    if (parts.length > 0 && parts[0].length >= 3) {
      cleaned = parts[0];
    }
  }

  // Remove common generic suffix tags
  cleaned = cleaned.replace(/\b(arrival|center|point|viewpoint|stop \d+|day \d+)\b/gi, '').trim();

  return cleaned || landmarkName;
}

/**
 * Fetch a verified photograph of a monument / landscape from Wikipedia / Wikimedia Commons.
 * Strictly filters out portraits, human faces, paintings, flags and maps.
 */
export async function fetchLandmarkImage(landmarkName, destinationName = '') {
  const query = cleanLandmarkQuery(landmarkName, destinationName);
  if (!query) return null;

  const cacheKey = `img_${query.toLowerCase()}_${(destinationName || '').toLowerCase()}`;
  const cached = imageCache.get(cacheKey);
  if (cached) return cached;

  // Add travel/geographical intent so general queries don't match biographical people (e.g. Kokan matching painter Shiba Kokan)
  const isRegionOrCity = !destinationName || destinationName.toLowerCase() === query.toLowerCase();
  const searchQueries = isRegionOrCity
    ? [`${query} tourism India`, `${query} coast landscape`, `${query} travel`, query]
    : [`${query} ${destinationName}`, query, `${query} landmark`];

  for (const q of searchQueries) {
    try {
      const result = await queryWikiApi(q);
      if (result && result.thumb && isValidPhoto(result.thumb, result.title, q)) {
        imageCache.set(cacheKey, result.thumb);
        return result.thumb;
      }
    } catch (err) {
      logger.debug(`[ImageSearch] Failed query "${q}": ${err.message}`);
    }
  }

  return null;
}

/**
 * Query Wikipedia generator=search API with thumbnail request
 */
function queryWikiApi(searchTerm) {
  return new Promise((resolve) => {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchTerm)}&gsrlimit=1&prop=pageimages&pithumbsize=1200&format=json`;
    
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'TravelDiaries/1.0 (travel@traveldiaries.live)',
          'Accept': 'application/json',
        },
        timeout: 5000,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            const data = JSON.parse(raw);
            const pages = data.query?.pages;
            if (pages) {
              const firstPage = Object.values(pages)[0];
              const thumb = firstPage?.thumbnail?.source || null;
              resolve({ thumb, title: firstPage?.title || '' });
              return;
            }
            resolve(null);
          } catch {
            resolve(null);
          }
        });
      }
    );

    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

function isValidPhoto(url, title = '', searchTerm = '') {
  if (!url || typeof url !== 'string') return false;
  const lowerUrl = url.toLowerCase();
  const lowerTitle = (title || '').toLowerCase();

  // 1. Filter out SVG maps, icons, coats of arms, flags
  if (lowerUrl.endsWith('.svg') || lowerUrl.includes('.svg/')) return false;
  if (lowerUrl.includes('flag') || lowerUrl.includes('coat_of_arms') || lowerUrl.includes('locator_map')) return false;

  // 2. Filter out portraits, human faces, paintings, artists
  for (const ban of BANNED_PERSON_KEYWORDS) {
    if (lowerUrl.includes(ban) || lowerTitle.includes(ban)) {
      return false;
    }
  }

  // 3. Must be an image format
  if (!['.jpg', '.jpeg', '.png', '.webp'].some((ext) => lowerUrl.includes(ext))) {
    return false;
  }

  // 4. Relevance check: Wikipedia article title must share at least one meaningful word (>= 3 chars) with the search query
  if (searchTerm && typeof searchTerm === 'string') {
    const stopWords = new Set(['tourism', 'india', 'coast', 'landscape', 'travel', 'landmark', 'city', 'town', 'state']);
    const queryTokens = searchTerm
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));

    if (queryTokens.length > 0) {
      const titleTokens = lowerTitle.replace(/[^a-z0-9\s]/g, '').split(/\s+/);
      const hasMatch = queryTokens.some((qt) => titleTokens.some((tt) => tt.includes(qt) || qt.includes(tt)));
      if (!hasMatch) {
        return false;
      }
    }
  }

  return true;
}

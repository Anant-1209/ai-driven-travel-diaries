import Post from '../models/post.model.js';
import { errorHandler } from '../utils/error.js';
import { escapeRegex } from '../utils/sanitize.js';
import { extractReelPlacesService } from './ai.service.js';
import { INTERESTS } from '../validations/ai.validation.js';

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const AREA_RADIUS_KM = 50;

export const isYouTubeUrl = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && YOUTUBE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
};

// YouTube's public oEmbed endpoint gives the video title; we never fetch arbitrary user URLs (SSRF).
const youTubeTitle = async (url) => {
  if (!isYouTubeUrl(url)) return null;
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.title === 'string' ? data.title.slice(0, 300) : null;
  } catch {
    return null;
  }
};

// Unicode-aware so Hindi/Urdu captions keep their words.
const normalize = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// Guards against the AI inventing places: the name (or its main word) must appear in what the user gave us.
export const isMentioned = (name, sourceText) => {
  const source = ` ${normalize(sourceText)} `;
  const target = normalize(name);
  if (!target) return false;
  if (source.includes(` ${target} `)) return true;
  const mainWord = target.split(' ').filter((w) => w.length >= 4).sort((a, b) => b.length - a.length)[0];
  return Boolean(mainWord && source.includes(` ${mainWord} `));
};

const distanceKm = (a, b) => {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

// Places within ~50 km of each other can share one base; each extra area needs its own night(s).
export const groupIntoAreas = (points) => {
  const areas = [];
  for (const point of points) {
    const near = areas.filter((area) => area.some((p) => distanceKm(p, point) <= AREA_RADIUS_KM));
    const merged = [point, ...near.flat()];
    for (const area of near) areas.splice(areas.indexOf(area), 1);
    areas.push(merged);
  }
  return areas;
};

const matchPlace = async (name) => {
  const pattern = escapeRegex(name);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const guide = await Post.findOne({ $or: [{ slug }, { title: { $regex: `^${pattern}\\b`, $options: 'i' } }] })
    .select('slug title coordinates')
    .lean();
  if (guide) {
    return { matchType: 'guide', guide: { slug: guide.slug, title: guide.title }, lat: guide.coordinates?.lat, lng: guide.coordinates?.lng };
  }
  const withStop = await Post.findOne({ 'waypoints.name': { $regex: `\\b${pattern}\\b`, $options: 'i' } })
    .select('slug title waypoints')
    .lean();
  if (withStop) {
    const stop = withStop.waypoints.find((w) => new RegExp(`\\b${pattern}\\b`, 'i').test(w.name));
    return { matchType: 'stop', guide: { slug: withStop.slug, title: withStop.title }, lat: stop?.lat, lng: stop?.lng };
  }
  return { matchType: null, guide: null, lat: null, lng: null };
};

export const planFromReelService = async ({ url, text }) => {
  const title = url ? await youTubeTitle(url) : null;
  const sourceText = [title, text].filter(Boolean).join('\n');
  if (sourceText.trim().length < 3) {
    throw errorHandler(
      400,
      isYouTubeUrl(url || '')
        ? "We couldn't read that video. Paste its title or description instead."
        : "We can't open Instagram or other apps directly. Please paste the reel's caption too."
    );
  }

  const extracted = await extractReelPlacesService(sourceText, INTERESTS);
  const unique = [...new Map(extracted.places.map((p) => [normalize(p.name), p])).values()];
  const mentioned = unique.filter((p) => isMentioned(p.name, sourceText));

  const places = await Promise.all(
    mentioned.map(async (p) => {
      const match = await matchPlace(p.name);
      return { name: p.name, state: p.state, verified: Boolean(match.guide), ...match };
    })
  );
  if (places.length === 0) {
    throw errorHandler(404, "We couldn't find any place names in this reel. Try pasting the caption or the places you saw.");
  }

  const located = places.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const areas = groupIntoAreas(located);
  let spanKm = 0;
  for (const a of located) for (const b of located) spanKm = Math.max(spanKm, distanceKm(a, b));

  const biggestArea = [...areas].sort((a, b) => b.length - a.length)[0];
  const mainGuide = biggestArea?.find((p) => p.guide)?.guide || places.find((p) => p.guide)?.guide;
  const unlocatedCount = places.length - located.length;
  // About 3 sights a day within one area, at least one day per area, half a day for each move between areas.
  const sightDays = areas.reduce((sum, area) => sum + Math.max(1, Math.ceil(area.length / 3)), 0);
  const suggestedDays = Math.min(
    14,
    Math.max(2, Math.ceil(sightDays + Math.max(0, areas.length - 1) * 0.5 + unlocatedCount / 3))
  );

  const warnings = [];
  if (areas.length > 1) {
    warnings.push(
      `These places are in ${areas.length} different areas, up to ${Math.round(spanKm)} km apart in a straight line (roads are longer). Plan at least one night in each area.`
    );
  }
  const unverified = places.filter((p) => !p.verified).map((p) => p.name);
  if (unverified.length) {
    warnings.push(`We don't have verified details for ${unverified.join(', ')} yet; check timings and access locally.`);
  }

  return {
    source: { youtubeTitle: title },
    places: places.map(({ lat, lng, ...rest }) => rest),
    areas: areas.length,
    spanKm: Math.round(spanKm),
    suggestedDays,
    interests: extracted.interests,
    destination: mainGuide ? mainGuide.title.split(':')[0].trim() : places[0].name,
    warnings,
  };
};

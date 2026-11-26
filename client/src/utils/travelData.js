export const TRAVELER_OPTIONS = [
  { value: 'family_elders', label: 'Family with elders', emoji: '👵' },
  { value: 'family_kids', label: 'Family with kids', emoji: '🧒' },
  { value: 'couple', label: 'Couple', emoji: '💑' },
  { value: 'friends', label: 'Friends', emoji: '🧑‍🤝‍🧑' },
  { value: 'solo', label: 'Solo', emoji: '🎒' },
];

export const PACE_OPTIONS = [
  { value: 'relaxed', label: 'Relaxed (2-3 stops/day)' },
  { value: 'balanced', label: 'Balanced (3-4 stops/day)' },
  { value: 'packed', label: 'Packed (see a lot)' },
];

export const INTERESTS = [
  { value: 'nature', label: 'Nature' },
  { value: 'heritage', label: 'Heritage' },
  { value: 'food', label: 'Food' },
  { value: 'adventure', label: 'Adventure' },
  { value: 'spiritual', label: 'Spiritual' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'photography', label: 'Photography' },
  { value: 'offbeat', label: 'Offbeat' },
];

// Must match PRICE_ITEMS in models/trip.model.js.
export const PRICE_ITEMS = [
  { value: 'stay_night', label: 'Hotel / homestay per room per night' },
  { value: 'cab_day', label: 'Cab for a full day' },
  { value: 'local_taxi', label: 'Local taxi / auto ride' },
  { value: 'pony_ride', label: 'Pony ride' },
  { value: 'shikara_hour', label: 'Shikara / boat ride (1 hour)' },
  { value: 'guide_day', label: 'Local guide for a day' },
  { value: 'meal', label: 'Meal per person' },
  { value: 'entry_ticket', label: 'Entry / activity ticket' },
];

// Must match ADVISORY_LIFETIME_DAYS in models/advisory.model.js.
export const ALERT_CATEGORIES = [
  { value: 'road', label: 'Road / traffic', emoji: '🚧' },
  { value: 'weather', label: 'Weather', emoji: '🌧️' },
  { value: 'closure', label: 'Closed / not running', emoji: '⛔' },
  { value: 'permit', label: 'Permit / ID rule', emoji: '🪪' },
  { value: 'connectivity', label: 'Mobile / internet', emoji: '📶' },
  { value: 'scam', label: 'Scam / overcharging', emoji: '⚠️' },
  { value: 'safety', label: 'Safety', emoji: '🛟' },
  { value: 'tip', label: 'Useful tip', emoji: '💡' },
];

export const formatINR = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

export const timeAgo = (date) => {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
};

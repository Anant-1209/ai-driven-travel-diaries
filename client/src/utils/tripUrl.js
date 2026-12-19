export const tripSlug = (trip) =>
  (trip?.title || trip?.destination || 'trip')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'trip';

export const tripPath = (trip) => `/trip/${tripSlug(trip)}/${encodeURIComponent(trip.shareId)}`;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const RANGE = /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(?:to|-|–|—|till|until|through)\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;

// Reads text like "October to March" or "Apr–Jun"; returns 0-based month indexes or null.
export const parseSeason = (text) => {
  const match = String(text || '').match(RANGE);
  if (!match) return null;
  return { from: MONTHS.indexOf(match[1].toLowerCase()), to: MONTHS.indexOf(match[2].toLowerCase()) };
};

export const isMonthInSeason = ({ from, to }, month) =>
  from <= to ? month >= from && month <= to : month >= from || month <= to;

export const seasonCheck = (bestSeason, startDate) => {
  const season = parseSeason(bestSeason);
  if (!season || !startDate) return null;
  const month = new Date(startDate).getUTCMonth();
  if (Number.isNaN(month)) return null;
  return { bestSeason, travelMonth: MONTH_NAMES[month], inSeason: isMonthInSeason(season, month) };
};

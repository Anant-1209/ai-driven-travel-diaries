import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR, timeAgo } from '../utils/travelData';

export function FairPriceTable({ prices }) {
  if (!prices?.length) return null;
  return (
    <div className='mt-6'>
      <h3 className='text-lg font-bold'>Fair prices: what travelers actually paid</h3>
      <p className='text-xs text-slate-500 mb-2'>
        From the last 12 months. Shown only when at least 3 travelers reported it; extreme prices are left out.
      </p>
      <div className='overflow-x-auto'>
        <table className='w-full text-sm'>
          <thead>
            <tr className='text-left text-slate-500 border-b border-slate-200 dark:border-slate-700'>
              <th className='py-2 pr-3'>Item</th>
              <th className='py-2 pr-3'>Fair range</th>
              <th className='py-2 pr-3'>Typical</th>
              <th className='py-2'>Based on</th>
            </tr>
          </thead>
          <tbody>
            {prices.map((p) => (
              <tr key={p.item} className='border-b border-slate-100 dark:border-slate-800'>
                <td className='py-2 pr-3'>{p.label}</td>
                <td className='py-2 pr-3 font-semibold'>
                  {formatINR(p.low)} - {formatINR(p.high)}
                </td>
                <td className='py-2 pr-3'>{formatINR(p.typical)}</td>
                <td className='py-2 text-xs text-slate-500'>
                  {p.reports} travelers · latest {timeAgo(p.lastReportedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function TravelerInsights({ placeSlug, placeName }) {
  const [insights, setInsights] = useState(null);

  useEffect(() => {
    fetch(`/api/trip/insights?place=${encodeURIComponent(placeSlug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(setInsights)
      .catch(() => {});
  }, [placeSlug]);

  if (!insights) return null;

  if (insights.count === 0) {
    return (
      <section className='max-w-5xl mx-auto w-full px-3 my-8'>
        <div className='p-5 rounded-2xl border border-dashed border-teal-400'>
          <p className='font-semibold'>No traveler reports for {placeName} yet.</p>
          <p className='text-sm text-slate-500 mt-1'>
            Plan your trip here and answer 3 quick questions when you&apos;re back. Your answers help the next traveler.
          </p>
          <Link to='/ai-planner' className='inline-block mt-2 text-sm font-semibold text-teal-600 hover:underline'>
            Plan a trip →
          </Link>
        </div>
      </section>
    );
  }

  const tiles = [
    { label: 'Average rating', value: `★ ${insights.avgRating}/5` },
    {
      label: 'Typical spend per person per day',
      value: insights.medianDailySpendINR !== null ? formatINR(insights.medianDailySpendINR) : '—',
    },
    {
      label: 'Found getting around easy',
      value: insights.transportEasyPercent !== null ? `${insights.transportEasyPercent}%` : '—',
    },
  ];

  return (
    <section className='max-w-5xl mx-auto w-full px-3 my-10'>
      <p className='text-xs uppercase tracking-widest text-teal-600 font-semibold'>From real trips</p>
      <h2 className='text-2xl font-bold'>What travelers report about {placeName}</h2>
      <p className='text-sm text-slate-500 mb-4'>
        Based on {insights.count} completed {insights.count === 1 ? 'trip' : 'trips'} planned on Travel Diaries.
      </p>
      <div className='grid grid-cols-1 sm:grid-cols-3 gap-4'>
        {tiles.map((tile) => (
          <div key={tile.label} className='p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 text-center'>
            <p className='text-2xl font-extrabold text-teal-700 dark:text-teal-300'>{tile.value}</p>
            <p className='text-xs text-slate-500 mt-1'>{tile.label}</p>
          </div>
        ))}
      </div>
      <FairPriceTable prices={insights.fairPrices} />
      {insights.tips.length > 0 && (
        <ul className='mt-6 space-y-3'>
          {insights.tips.map((tip, index) => (
            <li key={index} className='p-4 rounded-2xl border border-slate-200 dark:border-slate-700'>
              <p className='text-sm'>&ldquo;{tip.tip}&rdquo;</p>
              <p className='text-xs text-slate-500 mt-1'>
                @{tip.username} · {tip.budget} trip · {new Date(tip.date).toLocaleDateString()}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

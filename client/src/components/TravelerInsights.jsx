import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR, timeAgo } from '../utils/travelData';
import { useSocket } from '../context/SocketContext';

const VERDICT_STYLE = {
  fair: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200',
  high: 'bg-red-100 text-red-900 dark:bg-red-900/30 dark:text-red-200',
  low: 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200',
  unknown: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

function PriceCheck({ placeSlug, prices }) {
  const [item, setItem] = useState(prices[0].item);
  const [amount, setAmount] = useState('');
  const [result, setResult] = useState(null);

  const check = async (e) => {
    e.preventDefault();
    const params = new URLSearchParams({ place: placeSlug, item, amount });
    const res = await fetch(`/api/trip/price-check?${params}`);
    setResult(res.ok ? await res.json() : { verdict: 'unknown', message: 'Could not check this price right now.' });
  };

  return (
    <form onSubmit={check} className='mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800'>
      <p className='font-semibold text-sm'>Got a quote? Check if it&apos;s fair</p>
      <div className='flex flex-wrap gap-2 mt-2'>
        <select
          value={item}
          onChange={(e) => setItem(e.target.value)}
          className='rounded-lg border-slate-300 dark:bg-slate-900 dark:border-slate-600 text-sm'
        >
          {prices.map((p) => (
            <option key={p.item} value={p.item}>
              {p.label}
            </option>
          ))}
        </select>
        <input
          type='number'
          min={1}
          required
          placeholder='Quoted ₹'
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className='w-32 rounded-lg border-slate-300 dark:bg-slate-900 dark:border-slate-600 text-sm'
        />
        <button type='submit' className='px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold'>
          Check
        </button>
      </div>
      {result && (
        <p className={`mt-3 p-3 rounded-xl text-sm ${VERDICT_STYLE[result.verdict]}`}>
          <span className='font-semibold'>
            {{ fair: '✅ Fair price.', high: '⚠️ Too high.', low: '🤔 Unusually low.', unknown: '' }[result.verdict]}
          </span>{' '}
          {result.message}
          {result.low && ` Travelers paid ${formatINR(result.low)} - ${formatINR(result.high)}.`}
        </p>
      )}
    </form>
  );
}

export function FairPriceTable({ prices, placeSlug }) {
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
      {placeSlug && <PriceCheck placeSlug={placeSlug} prices={prices} />}
    </div>
  );
}

export default function TravelerInsights({ placeSlug, placeName, postId }) {
  const [insights, setInsights] = useState(null);
  const socket = useSocket();

  useEffect(() => {
    const loadInsights = () =>
      fetch(`/api/trip/insights?place=${encodeURIComponent(placeSlug)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then(setInsights)
        .catch(() => {});
    const onNewComment = (comment) => {
      if (String(comment.postId) === String(postId)) loadInsights();
    };

    loadInsights();
    socket?.on('newComment', onNewComment);
    return () => socket?.off('newComment', onNewComment);
  }, [placeSlug, postId, socket]);

  if (!insights) return null;

  if (insights.count === 0) {
    return (
      <section className='max-w-5xl mx-auto w-full px-3 my-8'>
        <div className='p-5 rounded-2xl border border-dashed border-teal-400'>
          <p className='font-semibold'>No traveler reports for {placeName} yet.</p>
          <p className='text-sm text-slate-500 mt-1'>
            A rated guide review counts as a traveler report. For the 3 trip questions, open your saved trip page and use its feedback card.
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
      <p className='text-xs uppercase tracking-widest text-teal-600 font-semibold'>From traveler reports</p>
      <h2 className='text-2xl font-bold'>What travelers report about {placeName}</h2>
      <p className='text-sm text-slate-500 mb-4'>
        Based on {insights.count} traveler {insights.count === 1 ? 'report' : 'reports'}.
      </p>
      <div className='grid grid-cols-1 sm:grid-cols-3 gap-4'>
        {tiles.map((tile) => (
          <div key={tile.label} className='p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 text-center'>
            <p className='text-2xl font-extrabold text-teal-700 dark:text-teal-300'>{tile.value}</p>
            <p className='text-xs text-slate-500 mt-1'>{tile.label}</p>
          </div>
        ))}
      </div>
      <FairPriceTable prices={insights.fairPrices} placeSlug={placeSlug} />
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

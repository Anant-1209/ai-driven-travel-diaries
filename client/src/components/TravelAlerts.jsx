import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Button, Select, Textarea } from 'flowbite-react';
import { ALERT_CATEGORIES, timeAgo } from '../utils/travelData';

const categoryInfo = (value) => ALERT_CATEGORIES.find((c) => c.value === value) || { emoji: 'ℹ️', label: value };

export function AlertItem({ alert, onVote }) {
  const info = categoryInfo(alert.category);
  return (
    <li className='p-4 rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20'>
      <div className='flex items-start gap-3'>
        <span className='text-2xl' aria-hidden>{info.emoji}</span>
        <div className='flex-1'>
          <p className='text-sm font-medium'>{alert.message}</p>
          <p className='text-xs text-slate-500 mt-1'>
            {info.label} · confirmed by {alert.confirmations} {alert.confirmations === 1 ? 'traveler' : 'travelers'} · last confirmed{' '}
            {timeAgo(alert.lastConfirmedAt)}
            {alert.verifiedByAdmin && <span className='ml-2 text-teal-700 dark:text-teal-300 font-semibold'>✓ Verified</span>}
          </p>
          {onVote && (
            <div className='flex gap-2 mt-2'>
              <button
                type='button'
                onClick={() => onVote(alert, 'confirm')}
                className={`text-xs px-2 py-1 rounded-lg border ${alert.confirmedByMe ? 'bg-teal-600 text-white border-teal-600' : 'border-slate-300 dark:border-slate-600'}`}
              >
                👍 Still true
              </button>
              <button
                type='button'
                onClick={() => onVote(alert, 'dispute')}
                className={`text-xs px-2 py-1 rounded-lg border ${alert.disputedByMe ? 'bg-slate-600 text-white border-slate-600' : 'border-slate-300 dark:border-slate-600'}`}
              >
                Not anymore
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export default function TravelAlerts({ placeSlug, placeName }) {
  const { currentUser } = useSelector((state) => state.user);
  const [alerts, setAlerts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState('road');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetch(`/api/advisory?place=${encodeURIComponent(placeSlug)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then(setAlerts)
      .catch(() => {});
  }, [placeSlug, currentUser?._id]);

  const vote = async (alert, action) => {
    if (!currentUser) return setError('Sign in to confirm alerts.');
    const res = await fetch(`/api/advisory/${alert._id}/${action}`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setError(data.message || 'Could not save your answer.');
    setAlerts((prev) => (data.hidden ? prev.filter((a) => a._id !== alert._id) : prev.map((a) => (a._id === alert._id ? data : a))));
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      setSending(true);
      setError(null);
      const res = await fetch('/api/advisory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placeSlug, category, message: message.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not post this alert.');
      setAlerts((prev) => [data, ...prev]);
      setMessage('');
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className='max-w-5xl mx-auto w-full px-3 my-10'>
      <p className='text-xs uppercase tracking-widest text-amber-600 font-semibold'>Live from travelers on the ground</p>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <h2 className='text-2xl font-bold'>Heads-up for {placeName} right now</h2>
        {currentUser ? (
          <Button size='sm' color='warning' onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ Post an alert'}
          </Button>
        ) : (
          <Link to={`/sign-in?redirect=/post/${placeSlug}`} className='text-sm font-semibold text-teal-600 hover:underline'>
            Sign in to post an alert
          </Link>
        )}
      </div>
      <p className='text-sm text-slate-500 mb-4'>
        Road closures, permits, scams, mobile signal. Alerts disappear automatically unless other travelers confirm they&apos;re still true.
      </p>

      {showForm && (
        <form onSubmit={submit} className='mb-5 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col gap-3'>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} className='max-w-xs'>
            {ALERT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.emoji} {c.label}
              </option>
            ))}
          </Select>
          <Textarea
            rows={2}
            required
            minLength={10}
            maxLength={280}
            placeholder='e.g. Mughal Road closed after 4pm for snow clearing (seen today)'
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <Button type='submit' size='sm' gradientDuoTone='tealToLime' disabled={sending} className='self-start'>
            {sending ? 'Posting...' : 'Post alert'}
          </Button>
        </form>
      )}

      {error && <p className='text-sm text-red-600 mb-3'>{error}</p>}

      {alerts.length === 0 ? (
        <p className='p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 text-sm text-slate-500'>
          No active alerts. Been there recently? Share what the next traveler should know.
        </p>
      ) : (
        <ul className='space-y-3'>
          {alerts.map((alert) => (
            <AlertItem key={alert._id} alert={alert} onVote={vote} />
          ))}
        </ul>
      )}
    </section>
  );
}

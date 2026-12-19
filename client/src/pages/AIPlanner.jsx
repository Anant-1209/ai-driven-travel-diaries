import { Button, TextInput, Select, Spinner, Alert } from 'flowbite-react';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { whatsappUrl } from '../utils/share';
import { tripPath } from '../utils/tripUrl';
import { TRAVELER_OPTIONS, PACE_OPTIONS, INTERESTS, formatINR } from '../utils/travelData';
import { AlertItem } from '../components/TravelAlerts';
import { FairPriceTable } from '../components/TravelerInsights';
import ItineraryContent from '../components/ItineraryContent';

const PENDING_PLAN_KEY = 'pendingPlan';

const INITIAL_FORM = {
  destination: '',
  days: '3',
  budget: 'Moderate',
  travelers: '',
  pace: 'balanced',
  interests: [],
  startDate: '',
  origin: '',
  mustSee: [],
};

// Empty optional fields are left out so the API only sees real answers.
const planRequest = (form) => ({
  destination: form.destination,
  days: form.days,
  budget: form.budget,
  pace: form.pace,
  ...(form.travelers && { travelers: form.travelers }),
  ...(form.interests.length && { interests: form.interests }),
  ...(form.startDate && { startDate: form.startDate }),
  ...(form.origin.trim() && { origin: form.origin.trim() }),
  ...(form.mustSee.length && { mustSee: form.mustSee }),
});

function PlanFacts({ facts, destination }) {
  if (!facts) return null;
  if (!facts.place) {
    return (
      <div className='mt-8 p-5 rounded-2xl border border-dashed border-amber-400 bg-amber-50/50 dark:bg-amber-950/20'>
        <p className='font-semibold'>We don&apos;t have verified traveler data for {destination} yet.</p>
        <p className='text-sm text-slate-600 dark:text-slate-400 mt-1'>
          This plan is AI-only. Double-check opening hours, prices and road status locally. After your trip, your answers
          will help the next traveler.
        </p>
      </div>
    );
  }

  const { place, season, advisories, insights } = facts;
  return (
    <section className='mt-8 p-5 rounded-2xl border border-teal-200 dark:border-teal-900 bg-teal-50/40 dark:bg-slate-800'>
      <p className='text-xs uppercase tracking-widest text-teal-600 font-semibold'>Verified before you go</p>
      <h2 className='text-xl font-bold'>What we know about {place.title.split(':')[0]}</h2>
      <p className='text-xs text-slate-500 mb-4'>
        From our destination guide and recent traveler reports, not from the AI.
      </p>

      <div className='grid sm:grid-cols-2 gap-3'>
        {season && (
          <div
            className={`p-3 rounded-xl text-sm ${season.inSeason ? 'bg-emerald-100 dark:bg-emerald-900/30' : 'bg-red-100 dark:bg-red-900/30'}`}
          >
            <p className='font-semibold'>
              {season.inSeason ? '✅ Good time to go' : '⚠️ Outside the best season'}
            </p>
            <p>
              You travel in {season.travelMonth}; best season is {season.bestSeason}.
            </p>
          </div>
        )}
        {place.permits && (
          <div className='p-3 rounded-xl text-sm bg-white dark:bg-slate-900'>
            <p className='font-semibold'>🪪 Permits</p>
            <p>{place.permits}</p>
          </div>
        )}
        {insights && (
          <div className='p-3 rounded-xl text-sm bg-white dark:bg-slate-900'>
            <p className='font-semibold'>🧳 {insights.reports} travelers reported back</p>
            <p>
              Rated ★ {insights.avgRating}/5
              {insights.medianDailySpendINR ? ` · typical spend ${formatINR(insights.medianDailySpendINR)}/person/day` : ''}
              {insights.transportEasyPercent !== null ? ` · ${insights.transportEasyPercent}% found getting around easy` : ''}
            </p>
          </div>
        )}
      </div>

      {advisories.length > 0 && (
        <div className='mt-5'>
          <h3 className='font-bold mb-2'>Live alerts from travelers</h3>
          <ul className='space-y-2'>
            {advisories.map((alert) => (
              <AlertItem key={alert._id} alert={alert} />
            ))}
          </ul>
        </div>
      )}

      <FairPriceTable prices={insights?.fairPrices} placeSlug={place.slug} />

      <Link to={`/post/${place.slug}`} className='inline-block mt-4 text-sm font-semibold text-teal-600 hover:underline'>
        Open the full {place.title.split(':')[0]} guide: map, stays, guides and stories →
      </Link>
    </section>
  );
}

export default function AIPlanner() {
  const { currentUser } = useSelector((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();
  const [formData, setFormData] = useState(() => ({ ...INITIAL_FORM, ...location.state?.prefill }));
  const [loading, setLoading] = useState(false);
  const [itinerary, setItinerary] = useState(null);
  const [facts, setFacts] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Restore a plan the user generated before signing in to save it.
  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING_PLAN_KEY);
    if (!pending) return;
    sessionStorage.removeItem(PENDING_PLAN_KEY);
    try {
      const plan = JSON.parse(pending);
      setFormData({ ...INITIAL_FORM, ...plan.formData });
      setItinerary(plan.itinerary);
      setFacts(plan.facts || null);
    } catch {
      // ignore a corrupted saved plan
    }
  }, []);

  const handleSave = async () => {
    if (!currentUser) {
      sessionStorage.setItem(PENDING_PLAN_KEY, JSON.stringify({ formData, itinerary, facts }));
      navigate('/sign-in?redirect=/ai-planner');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const { destination, days, budget, travelers, pace, startDate } = planRequest(formData);
      const res = await fetch('/api/trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination, days, budget, travelers, pace, startDate, itinerary }),
      });
      const data = await res.json();
      if (res.ok) navigate(tripPath(data));
      else setError(data.message || 'Could not save this trip.');
    } catch {
      setError('Could not save this trip. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const shareText = itinerary
    ? `My ${formData.days}-day trip plan for ${formData.destination} ✈️\n\n${itinerary.slice(0, 700)}…\n\nPlan your own trip free: ${window.location.origin}/ai-planner`
    : '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/ai/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planRequest(formData)),
      });
      const data = await res.json();
      if (res.ok) {
        setItinerary(data.itinerary);
        setFacts(data.facts || null);
      } else {
        const errorMsg = data.message?.error?.message || data.message || 'Something went wrong.';
        if (errorMsg.includes('high demand')) {
          setError('The AI is a bit busy right now! 🤖 Please wait 10 seconds and try again.');
        } else {
          setError(errorMsg);
        }
      }
    } catch (error) {
      setError('Could not connect to the AI service.');
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='p-3 max-w-4xl mx-auto min-h-screen'>
      <h1 className='text-center text-4xl my-7 font-semibold text-teal-600'>✨ AI Travel Planner</h1>
      <p className='text-center -mt-4 mb-6 text-sm'>
        <Link to='/plan-reel' className='text-purple-600 font-semibold hover:underline'>
          🎬 Saw a travel reel you loved? Plan that trip →
        </Link>
      </p>
      {formData.mustSee.length > 0 && (
        <div className='mb-4 p-3 rounded-xl bg-purple-50 dark:bg-purple-950/30 text-sm'>
          <p className='font-semibold mb-2'>From your reel (the plan will include these if realistic):</p>
          <div className='flex flex-wrap gap-2'>
            {formData.mustSee.map((name) => (
              <span key={name} className='flex items-center gap-1 px-3 py-1 rounded-full bg-white dark:bg-slate-800'>
                {name}
                <button
                  type='button'
                  aria-label={`Remove ${name}`}
                  onClick={() => setFormData({ ...formData, mustSee: formData.mustSee.filter((n) => n !== name) })}
                  className='text-slate-400 hover:text-red-500'
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
      <form className='flex flex-col gap-4' onSubmit={handleSubmit}>
        <TextInput
          type='text'
          maxLength={100}
          placeholder='Where do you want to go? (e.g., Tokyo, Japan)'
          required
          value={formData.destination}
          onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
        />
        <div className='flex gap-4'>
          <Select
            required
            onChange={(e) => setFormData({ ...formData, days: e.target.value })}
            value={formData.days}
          >
            {[1, 2, 3, 4, 5, 7, 10, 14].map((d) => (
              <option key={d} value={d}>{d} Days</option>
            ))}
          </Select>
          <Select
            required
            onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
            value={formData.budget}
          >
            <option value='Budget'>Backpacker / Budget</option>
            <option value='Moderate'>Moderate</option>
            <option value='Luxury'>Luxury</option>
          </Select>
        </div>

        <div>
          <p className='text-sm font-semibold mb-2'>Who&apos;s going?</p>
          <div className='flex flex-wrap gap-2'>
            {TRAVELER_OPTIONS.map((option) => (
              <button
                key={option.value}
                type='button'
                onClick={() =>
                  setFormData({ ...formData, travelers: formData.travelers === option.value ? '' : option.value })
                }
                className={`px-3 py-2 rounded-xl border text-sm ${
                  formData.travelers === option.value
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {option.emoji} {option.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className='text-sm font-semibold mb-2'>What do you enjoy?</p>
          <div className='flex flex-wrap gap-2'>
            {INTERESTS.map((interest) => {
              const active = formData.interests.includes(interest.value);
              return (
                <button
                  key={interest.value}
                  type='button'
                  onClick={() =>
                    setFormData({
                      ...formData,
                      interests: active
                        ? formData.interests.filter((i) => i !== interest.value)
                        : [...formData.interests, interest.value],
                    })
                  }
                  className={`px-3 py-1.5 rounded-full border text-xs ${
                    active ? 'bg-purple-600 text-white border-purple-600' : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {interest.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className='grid sm:grid-cols-3 gap-4'>
          <label className='text-sm'>
            <span className='font-semibold'>Pace</span>
            <Select value={formData.pace} onChange={(e) => setFormData({ ...formData, pace: e.target.value })}>
              {PACE_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </label>
          <label className='text-sm'>
            <span className='font-semibold'>Travel date (optional)</span>
            <TextInput
              type='date'
              value={formData.startDate}
              onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
            />
          </label>
          <label className='text-sm'>
            <span className='font-semibold'>Starting from (optional)</span>
            <TextInput
              type='text'
              maxLength={80}
              placeholder='e.g. Pune'
              value={formData.origin}
              onChange={(e) => setFormData({ ...formData, origin: e.target.value })}
            />
          </label>
        </div>
        <Button type='submit' gradientDuoTone='purpleToPink' disabled={loading}>
          {loading ? <Spinner /> : 'Generate My Itinerary'}
        </Button>
      </form>

      {error && (
        <Alert color='failure' className='mt-5'>
          {error}
        </Alert>
      )}

      {itinerary && <PlanFacts facts={facts} destination={formData.destination} />}

      {itinerary && (
        <div className='mt-8 p-6 bg-slate-50 dark:bg-slate-800 rounded-lg shadow-md'>
          <div className='prose dark:prose-invert max-w-none'>
            <ItineraryContent>{itinerary}</ItineraryContent>
          </div>
          <div className='flex flex-wrap gap-3 mt-6 pt-4 border-t border-slate-200 dark:border-slate-700'>
            <Button gradientDuoTone='tealToLime' onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : currentUser ? 'Save trip' : 'Sign in to save this trip'}
            </Button>
            <a
              href={whatsappUrl(shareText)}
              target='_blank'
              rel='noopener noreferrer'
              className='px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold'
            >
              Share on WhatsApp
            </a>
          </div>
          <p className='mt-3 text-xs text-slate-500'>
            Save the trip to get a shareable link, a checklist and a printable PDF.
          </p>
        </div>
      )}
    </div>
  );
}

import { Alert, Button, Spinner, Textarea, TextInput } from 'flowbite-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';

export default function PlanReel() {
  const navigate = useNavigate();
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState([]);

  const findPlaces = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);
      setResult(null);
      const res = await fetch('/api/ai/reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(url.trim() && { url: url.trim() }), ...(text.trim() && { text: text.trim() }) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not read this reel. Please try again.');
      setResult(data);
      setSelected(data.places.map((p) => p.name));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggle = (name) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));

  const makePlan = () =>
    navigate('/ai-planner', {
      state: {
        prefill: {
          destination: result.destination,
          days: String(result.suggestedDays),
          interests: result.interests,
          mustSee: selected,
        },
      },
    });

  return (
    <main className='p-3 max-w-3xl mx-auto min-h-screen'>
      <Helmet>
        <title>Plan this reel | Travel Diaries</title>
      </Helmet>
      <h1 className='text-center text-4xl mt-7 font-semibold text-teal-600'>🎬 Plan this reel</h1>
      <p className='text-center text-slate-500 mt-2 mb-7'>
        Saw a travel reel or vlog you loved? Paste it here. We find the places, tell you what&apos;s realistic, and build
        the trip.
      </p>

      <form onSubmit={findPlaces} className='flex flex-col gap-4'>
        <TextInput
          type='url'
          maxLength={500}
          placeholder='Reel or YouTube link (optional)'
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Textarea
          rows={4}
          maxLength={3000}
          placeholder={'Paste the caption or description, or type the places you saw.\ne.g. "Pahalgam ➜ Betaab Valley ➜ Gulmarg gondola #kashmir"'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className='text-xs text-slate-500 -mt-2'>
          YouTube titles are read automatically. For Instagram, please paste the caption; we can&apos;t open the app.
        </p>
        <Button type='submit' gradientDuoTone='purpleToPink' disabled={loading}>
          {loading ? <Spinner /> : 'Find the places'}
        </Button>
      </form>

      {error && (
        <Alert color='failure' className='mt-5'>
          {error}
        </Alert>
      )}

      {result && (
        <section className='mt-8 p-5 rounded-2xl border border-slate-200 dark:border-slate-700'>
          {result.source.youtubeTitle && (
            <p className='text-xs text-slate-500 mb-2'>Video: “{result.source.youtubeTitle}”</p>
          )}
          <h2 className='text-xl font-bold'>Places in this reel</h2>
          <p className='text-sm text-slate-500 mb-3'>Untick anything you don&apos;t want to visit.</p>
          <ul className='space-y-2'>
            {result.places.map((place) => (
              <li key={place.name} className='flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800'>
                <input
                  type='checkbox'
                  className='rounded text-teal-600'
                  checked={selected.includes(place.name)}
                  onChange={() => toggle(place.name)}
                  aria-label={`Include ${place.name}`}
                />
                <span className='flex-1'>
                  <span className='font-semibold'>{place.name}</span>
                  {place.state && <span className='text-xs text-slate-500'> · {place.state}</span>}
                </span>
                {place.verified ? (
                  <Link
                    to={`/post/${place.guide.slug}`}
                    className='text-xs px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                  >
                    ✓ In our {place.guide.title.split(':')[0]} guide
                  </Link>
                ) : (
                  <span className='text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'>
                    Not verified yet
                  </span>
                )}
              </li>
            ))}
          </ul>

          <div className='grid sm:grid-cols-2 gap-3 mt-5'>
            <div className='p-3 rounded-xl bg-teal-50 dark:bg-slate-800 text-sm'>
              <p className='font-semibold'>🗓️ Realistic trip length</p>
              <p>
                About {result.suggestedDays} days
                {result.areas > 1 ? ` across ${result.areas} areas` : ''}
                {result.spanKm > 0 ? ` (places up to ${result.spanKm} km apart)` : ''}.
              </p>
            </div>
            <div className='p-3 rounded-xl bg-teal-50 dark:bg-slate-800 text-sm'>
              <p className='font-semibold'>📍 Best base</p>
              <p>{result.destination}</p>
            </div>
          </div>

          {result.warnings.length > 0 && (
            <ul className='mt-4 space-y-2'>
              {result.warnings.map((warning) => (
                <li key={warning} className='p-3 rounded-xl text-sm bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900'>
                  ⚠️ {warning}
                </li>
              ))}
            </ul>
          )}

          <Button gradientDuoTone='tealToLime' className='mt-5' onClick={makePlan} disabled={selected.length === 0}>
            Turn this into my trip plan →
          </Button>
        </section>
      )}
    </main>
  );
}

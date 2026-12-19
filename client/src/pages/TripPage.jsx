import { Alert, Button, Spinner } from 'flowbite-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Helmet } from 'react-helmet-async';
import { whatsappUrl, tripShareText } from '../utils/share';
import { TripCountdown, TripChecklist, TripFeedback } from '../components/TripTools';
import TripExpenses from '../components/TripExpenses';
import ItineraryContent from '../components/ItineraryContent';
import { tripPath } from '../utils/tripUrl';

export default function TripPage() {
  const { shareId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useSelector((state) => state.user);
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refreshingItinerary, setRefreshingItinerary] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [expenses, setExpenses] = useState([]);
  const detailLookups = useRef(new Set());

  useEffect(() => {
    setError(null);
    fetch(`/api/trip/s/${shareId}`)
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) setTrip(data);
        else setError(data.message || 'Trip not found');
      })
      .catch(() => setError('Could not load this trip. Please try again.'));
  }, [shareId, currentUser?._id]);

  useEffect(() => {
    if (!trip?.isTourPackage || !trip.stops?.length) return undefined;
    if (detailLookups.current.has(trip._id)) return undefined;
    detailLookups.current.add(trip._id);
    const stopsNeedingDetails = trip.stops.filter((stop) => !stop.description || !stop.imageUrl);
    if (!stopsNeedingDetails.length) return undefined;

    let active = true;
    fetch('/api/places/details/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destination: trip.destination,
        names: stopsNeedingDetails.map((stop) => stop.name),
      }),
    })
      .then(async (response) => {
        const details = await response.json();
        if (!response.ok) throw new Error(details.message || 'Could not load place photos and descriptions.');
        return details;
      })
      .then((details) => {
        if (!active) return;
        const sourcedDetails = new Map(details.map((item) => [item.name, item]));
        if (sourcedDetails.size) {
          setTrip((current) => ({
            ...current,
            stops: current.stops.map((stop) => {
              const details = sourcedDetails.get(stop.name);
              return details
                ? {
                    ...stop,
                    description: stop.description || details.description,
                    sourceUrl: stop.sourceUrl || details.sourceUrl,
                    descriptionSource: stop.descriptionSource || details.source,
                    imageUrl: stop.imageUrl || details.imageUrl,
                    imageSourceUrl: stop.imageSourceUrl || details.imageSourceUrl,
                  }
                : stop;
            }),
          }));
        }
      })
      .catch((lookupError) => {
        if (active) console.warn('Optional sourced place details unavailable', lookupError);
      });

    return () => {
      active = false;
    };
  }, [trip]);

  const shareUrl = trip ? `${window.location.origin}${tripPath(trip)}` : `${window.location.origin}/trip/${shareId}`;

  useEffect(() => {
    if (trip && window.location.pathname !== tripPath(trip)) {
      navigate(tripPath(trip), { replace: true });
    }
  }, [trip, navigate]);

  const updateTrip = async (changes) => {
    const res = await fetch(`/api/trip/${trip._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    });
    const data = await res.json();
    if (res.ok) setTrip((prev) => ({ ...prev, ...changes }));
    else alert(data.message);
  };

  const copyToMyTrips = async () => {
    if (!currentUser) {
      navigate(`/sign-in?redirect=${encodeURIComponent(tripPath(trip))}`);
      return;
    }
    try {
      setBusy(true);
      const res = await fetch(`/api/trip/s/${shareId}/copy`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) navigate(tripPath(data));
      else alert(data.message);
    } finally {
      setBusy(false);
    }
  };

  const refreshItinerary = async () => {
    try {
      setRefreshingItinerary(true);
      const response = await fetch(`/api/trip/${trip._id}/regenerate-itinerary`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not refresh the itinerary.');
      setTrip((current) => ({ ...current, itinerary: data.itinerary }));
    } catch (refreshError) {
      alert(refreshError.message);
    } finally {
      setRefreshingItinerary(false);
    }
  };

  const deleteTrip = async () => {
    if (!window.confirm('Delete this trip? This cannot be undone.')) return;
    const res = await fetch(`/api/trip/${trip._id}`, { method: 'DELETE' });
    if (res.ok) navigate('/dashboard?tab=trips');
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  if (error) {
    return (
      <div className='max-w-2xl mx-auto p-6 min-h-screen'>
        <Alert color='failure'>{error}</Alert>
        <Link to='/ai-planner' className='inline-block mt-4 text-teal-600 hover:underline'>
          Plan a new trip →
        </Link>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className='flex justify-center items-center min-h-screen'>
        <Spinner size='xl' />
      </div>
    );
  }

  return (
    <main className='max-w-6xl mx-auto p-4 sm:p-6 min-h-screen'>
      <Helmet>
        <title>{trip.title} | Travel Diaries</title>
        <meta
          name='description'
          content={`${trip.days}-day ${trip.budget.toLowerCase()} trip plan for ${trip.destination}, with ${trip.stops?.length || 0} selected places.`}
        />
        {trip.destinationImage && <meta property='og:image' content={trip.destinationImage} />}
        <link rel='canonical' href={shareUrl} />
      </Helmet>

      <nav aria-label='Breadcrumb' className='mb-4 text-sm text-slate-500 dark:text-slate-400'>
        <Link to='/' className='hover:text-teal-700'>Travel Diaries</Link>
        <span className='mx-2'>/</span>
        {trip.placeSlug ? (
          <Link to={`/post/${trip.placeSlug}`} className='hover:text-teal-700'>{trip.destination}</Link>
        ) : (
          <span>{trip.destination}</span>
        )}
        <span className='mx-2'>/</span>
        <span className='text-slate-700 dark:text-slate-200'>Trip plan</span>
      </nav>

      <header className='relative isolate overflow-hidden rounded-[2rem] bg-slate-950 text-white shadow-xl'>
        {(trip.destinationImage || trip.stops?.find((stop) => stop.imageUrl)?.imageUrl) && (
          <img
            src={trip.destinationImage || trip.stops.find((stop) => stop.imageUrl).imageUrl}
            alt={`${trip.destination} travel guide`}
            className='absolute inset-0 -z-20 h-full w-full object-cover'
          />
        )}
        <div className='absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/90 via-slate-900/75 to-slate-900/25' />
        <div className='max-w-3xl px-6 py-10 sm:px-10 sm:py-14'>
          <p className='text-xs font-bold uppercase tracking-[0.2em] text-teal-200'>
            {trip.isTourPackage ? 'A community trip plan' : 'Your travel plan'}
          </p>
          <h1 className='mt-3 text-3xl font-extrabold leading-tight sm:text-5xl'>{trip.title}</h1>
          <p className='mt-3 text-base text-slate-100 sm:text-lg'>
            A practical {trip.days}-day plan for exploring {trip.destination}.
          </p>
          <div className='mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-200'>
          {trip.owner && (
            <span className='flex items-center gap-2'>
              {trip.owner.profilePicture && (
                <img src={trip.owner.profilePicture} alt='' className='h-7 w-7 rounded-full object-cover' />
              )}
              Planned by @{trip.owner.username}
            </span>
          )}
          {trip.copies > 0 && <span>Copied by {trip.copies} {trip.copies === 1 ? 'traveler' : 'travelers'}</span>}
          {!trip.isPublic && <span className='rounded-full bg-white/20 px-2 py-0.5 text-xs'>Private</span>}
          </div>
        </div>
      </header>

      <section
        aria-label='Trip summary'
        className={`relative -mt-5 mx-3 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:mx-8 sm:p-5 ${
          Number.isFinite(trip.routeDistanceKm) ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
        }`}
      >
        {[
          ['Duration', `${trip.days} ${trip.days === 1 ? 'day' : 'days'}`],
          ['Travel style', `${trip.budget} budget`],
          ['Places', `${trip.stops?.length || 0} selected`],
          ...(Number.isFinite(trip.routeDistanceKm)
            ? [['Driving estimate', `About ${trip.routeDistanceKm} km`]]
            : []),
        ].map(([label, value]) => (
          <div key={label} className='px-2 sm:px-3'>
            <p className='text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400'>{label}</p>
            <p className='mt-1 font-bold text-slate-900 dark:text-white'>{value}</p>
          </div>
        ))}
      </section>

      <div className='print:hidden flex flex-wrap gap-2 mt-5'>
        {trip.isPublic && (
          <a
            href={whatsappUrl(tripShareText(trip, shareUrl))}
            target='_blank'
            rel='noopener noreferrer'
            className='px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold'
          >
            Share on WhatsApp
          </a>
        )}
        {trip.isPublic && (
          <Button size='sm' color='light' onClick={copyLink}>
            {linkCopied ? 'Link copied!' : 'Copy link'}
          </Button>
        )}
        <Button size='sm' color='light' onClick={() => window.print()}>
          Download PDF
        </Button>
        {trip.isOwner && trip.isTourPackage && (
          <Button
            size='sm'
            color='light'
            title='Generate a richer day-by-day plan from these stops; this replaces the current itinerary.'
            onClick={refreshItinerary}
            disabled={refreshingItinerary}
          >
            {refreshingItinerary ? 'Refreshing itinerary…' : 'Refresh itinerary'}
          </Button>
        )}
        {!trip.isOwner && (
          <Button size='sm' gradientDuoTone='purpleToBlue' onClick={copyToMyTrips} disabled={busy}>
            {currentUser ? 'Copy to my trips' : 'Sign in to copy this trip'}
          </Button>
        )}
        {trip.isOwner && (
          <>
            <Button size='sm' color='light' onClick={() => updateTrip({ isPublic: !trip.isPublic })}>
              {trip.isPublic ? 'Make private' : 'Make public'}
            </Button>
            <Button size='sm' color='failure' outline onClick={deleteTrip}>
              Delete
            </Button>
          </>
        )}
      </div>

      {trip.isOwner && !trip.isPublic && (
        <p className='print:hidden mt-3 text-sm text-slate-500'>
          Only you can see this trip. Make it public to share it with family and friends.
        </p>
      )}

      {trip.isOwner && !trip.isTourPackage && <TripCountdown trip={trip} onUpdate={updateTrip} />}

      {trip.placeSlug && (
        <Link
          to={`/post/${trip.placeSlug}`}
          className='print:hidden inline-block mt-4 text-sm font-semibold text-teal-600 hover:underline'
        >
          Read the {trip.destination} travel guide →
        </Link>
      )}

      {(trip.isTourPackage || trip.stops?.length > 0) && (
        <section className='mt-10'>
          <div className='mb-5 flex flex-wrap items-end justify-between gap-3'>
            <div>
              <p className='text-xs font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300'>Your route</p>
              <h2 className='mt-1 text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl'>
                {trip.isTourPackage ? 'Places in this trip' : 'Places on your route'}
              </h2>
              <p className='mt-1 text-sm text-slate-600 dark:text-slate-300'>
                {trip.stops.length} selected places, shown in travel order.
              </p>
            </div>
            <span className='rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300'>
              Selected stop order
            </span>
          </div>
          {Number.isFinite(trip.routeDistanceKm) && Number.isFinite(trip.routeDurationMinutes) && (
            <div className='mb-5 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100'>
              <p>
                {trip.routeDistanceKm} km estimated driving route · {Math.floor(trip.routeDurationMinutes / 60)} hr{' '}
                {trip.routeDurationMinutes % 60} min driving, before breaks and traffic.
              </p>
            </div>
          )}
          <ol className='space-y-4'>
            {trip.stops.map((stop, index) => (
              <li key={`${stop.placeId}-${index}`} className='relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-5'>
                {index < trip.stops.length - 1 && (
                  <span aria-hidden='true' className='absolute bottom-[-1.25rem] left-5 top-12 w-px bg-slate-300 dark:bg-slate-700 sm:left-6' />
                )}
                <span className='relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-4 border-white bg-teal-700 text-sm font-bold text-white shadow dark:border-slate-950'>
                  {index + 1}
                </span>
                <article className='overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:grid sm:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1.2fr)]'>
                  <div className='relative flex h-48 items-center justify-center bg-gradient-to-br from-teal-100 via-sky-100 to-amber-100 px-6 text-center dark:from-slate-800 dark:via-slate-700 dark:to-slate-800 sm:h-full sm:min-h-56'>
                    <span>
                      <span className='block text-xs font-bold uppercase tracking-[0.16em] text-teal-800 dark:text-teal-200'>
                        Photo unavailable
                      </span>
                      <span className='mt-2 block text-base font-semibold text-slate-700 dark:text-slate-200'>
                        {stop.name}
                      </span>
                    </span>
                    {stop.imageUrl && (
                      <img
                        src={stop.imageUrl}
                        alt={stop.name}
                        loading='lazy'
                        className='absolute inset-0 z-10 h-full w-full bg-slate-100 object-cover dark:bg-slate-800'
                        onError={(event) => { event.currentTarget.hidden = true; }}
                      />
                    )}
                  </div>
                  <div className='p-5 sm:p-6'>
                    <p className='text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300'>
                      Stop {index + 1}{stop.type ? ` · ${stop.type}` : ''}
                    </p>
                    <h3 className='mt-1 text-xl font-bold leading-snug text-slate-900 dark:text-white'>{stop.name}</h3>
                    {stop.address && <p className='mt-2 text-sm text-slate-500 dark:text-slate-400'>{stop.address}</p>}
                    <p className='mt-4 text-sm leading-7 text-slate-700 dark:text-slate-300'>
                      {stop.description || `A selected stop on this ${trip.days}-day ${trip.destination} trip. Check the destination guide for local context and confirm access details before visiting.`}
                    </p>
                    {(stop.sourceUrl || stop.imageUrl) && (
                      <p className='mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold'>
                        {stop.sourceUrl && (
                          <a href={stop.sourceUrl} target='_blank' rel='noopener noreferrer' className='text-sky-700 underline dark:text-sky-300'>
                            Description: {stop.descriptionSource || 'Wikipedia'}
                          </a>
                        )}
                        {stop.imageUrl && stop.imageSourceUrl && (
                          <a href={stop.imageSourceUrl} target='_blank' rel='noopener noreferrer' className='text-sky-700 underline dark:text-sky-300'>
                            Photo credit and license: Wikimedia Commons
                          </a>
                        )}
                      </p>
                    )}
                  </div>
                </article>
              </li>
            ))}
          </ol>
          <p className='mt-5 text-xs text-slate-500 dark:text-slate-400'>
            Place listings use Geoapify and OpenStreetMap. Summaries and photos are attributed to their linked sources where available.
          </p>
        </section>
      )}

      {trip.isTourPackage && (
        <p className='mt-3 text-xs text-slate-500 dark:text-slate-400'>
          Creating a public package does not count as a completed visit. Copy it to My Trips to track your own travel and feedback.
        </p>
      )}

      <section className='mt-10'>
        <p className='text-xs font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300'>Day by day</p>
        <h2 className='mt-1 text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl'>Your itinerary</h2>
        <article className='mt-5 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-teal-50/40 p-4 shadow-sm dark:border-slate-700 dark:from-slate-900 dark:to-teal-950/20 sm:p-7'>
          <ItineraryContent>{trip.itinerary}</ItineraryContent>
        </article>
      </section>

      {trip.isOwner && !trip.isTourPackage && (
        <>
          <TripChecklist trip={trip} onUpdate={updateTrip} />
          <TripExpenses trip={trip} onChange={setExpenses} />
          <TripFeedback
            trip={trip}
            expenses={expenses}
            onSubmitted={(changes) => setTrip((prev) => ({ ...prev, ...changes }))}
          />
        </>
      )}

      <p className='print:hidden mt-4 text-xs text-slate-500'>
        AI-generated plan. Check timings, prices and permits locally before you travel.
      </p>
    </main>
  );
}

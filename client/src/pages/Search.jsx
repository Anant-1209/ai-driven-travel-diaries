import { Button, Select, TextInput, Spinner } from 'flowbite-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import PostCard from '../components/PostCard';
import { HiSparkles, HiLocationMarker, HiArrowRight } from 'react-icons/hi';
import { getRegionalDestinationSuggestions } from '../data/regionalDestinationSuggestions';
import { tripPath } from '../utils/tripUrl';
import { deduplicateDestinationGuides } from '../utils/destinationGuides';

export default function Search() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentUserId = useSelector((state) => state.user.currentUser?._id);
  const [sidebarData, setSidebarData] = useState({
    searchTerm: '',
    sort: 'desc',
    category: '',
  });

  const [posts, setPosts] = useState([]);
  const [regionalPosts, setRegionalPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [showPlacesExplorer, setShowPlacesExplorer] = useState(false);

  // Dynamic AI Place Discovery State
  const [discovering, setDiscovering] = useState(false);
  const [discoveryError, setDiscoveryError] = useState(null);
  const [customDiscoverPlace, setCustomDiscoverPlace] = useState('');
  const [places, setPlaces] = useState([]);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [widerPlaces, setWiderPlaces] = useState([]);
  const [nearbyStations, setNearbyStations] = useState([]);
  const [placesDestination, setPlacesDestination] = useState('');
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState('');
  const [tourPackages, setTourPackages] = useState([]);
  const [tourPackagesLoading, setTourPackagesLoading] = useState(false);
  const [tourPackagesError, setTourPackagesError] = useState('');
  const [selectedPlaces, setSelectedPlaces] = useState([]);
  const [placeDetails, setPlaceDetails] = useState({});
  const [expandedPlaceId, setExpandedPlaceId] = useState('');
  const [detailsLoadingId, setDetailsLoadingId] = useState('');
  const [packageDays, setPackageDays] = useState(3);
  const [packageBudget, setPackageBudget] = useState('Moderate');
  const [buildingPackage, setBuildingPackage] = useState(false);
  const [packageError, setPackageError] = useState('');

  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const searchTermFromUrl = urlParams.get('searchTerm') || '';
    const sortFromUrl = urlParams.get('sort') || 'desc';
    const categoryFromUrl = urlParams.get('category') || '';
    const controller = new AbortController();
    setSidebarData((current) => ({
      ...current,
      searchTerm: searchTermFromUrl,
      sort: sortFromUrl,
      category: categoryFromUrl,
    }));
    setFiltersOpen(!searchTermFromUrl);
    setShowPlacesExplorer(false);
    setPlaces([]);
    setNearbyPlaces([]);
    setWiderPlaces([]);
    setNearbyStations([]);
    setPlacesDestination('');
    setPlacesError('');
    setSelectedPlaces([]);
    setPlaceDetails({});
    setExpandedPlaceId('');
    setTourPackages([]);
    setTourPackagesError('');

    const fetchPosts = async () => {
      setLoading(true);
      setSearchError('');
      setRegionalPosts([]);
      urlParams.set('limit', '30');
      try {
        const destinationSuggestions = getRegionalDestinationSuggestions(searchTermFromUrl);
        const isCitySearch = Boolean(destinationSuggestions?.city);
        if (isCitySearch) {
          urlParams.set('searchTerm', destinationSuggestions.city);
          urlParams.set('destinationOnly', 'true');
        }
        const res = await fetch(`/api/post/getposts?${urlParams.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Could not load destination search results.');
        const data = await res.json();
        const results = deduplicateDestinationGuides(data.posts || []);
        setPosts(results);
        setShowMore(results.length === 30);

        const exactMatch = results.find((post) =>
          `${post.title || ''} ${post.slug || ''}`.toLowerCase().includes(searchTermFromUrl.toLowerCase())
        );
        const inferredState = exactMatch?.state || results.find((post) => post.state && post.state !== 'India')?.state;
        const suggestions = destinationSuggestions || getRegionalDestinationSuggestions(searchTermFromUrl, inferredState);
        const state = suggestions?.state || inferredState;

        if (searchTermFromUrl && state && state !== 'India' && !isCitySearch) {
          const regionalParams = new URLSearchParams({
            state,
            limit: '30',
            order: sortFromUrl,
          });
          if (categoryFromUrl) regionalParams.set('category', categoryFromUrl);
          const regionalRes = await fetch(`/api/post/getposts?${regionalParams.toString()}`, {
            signal: controller.signal,
          });
          if (!regionalRes.ok) throw new Error(`Could not load more travel diaries in ${state}.`);
          const regionalData = await regionalRes.json();
          const resultIds = new Set(results.map((post) => post._id));
          setRegionalPosts((regionalData.posts || []).filter(
            (post) =>
              post.state?.toLowerCase() === state.toLowerCase() &&
              !resultIds.has(post._id)
          ));
        }
      } catch (error) {
        if (error.name !== 'AbortError') setSearchError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchPosts();

    const fetchPackages = async () => {
      if (searchTermFromUrl.trim().length < 2) {
        setTourPackagesLoading(false);
        return;
      }

      setTourPackagesLoading(true);
      try {
        const params = new URLSearchParams({ destination: searchTermFromUrl });
        const response = await fetch(`/api/trip/packages?${params.toString()}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Could not load saved tour packages.');
        setTourPackages(data);
      } catch (error) {
        if (error.name !== 'AbortError') setTourPackagesError(error.message);
      } finally {
        if (!controller.signal.aborted) setTourPackagesLoading(false);
      }
    };
    fetchPackages();

    try {
      const savedPackage = JSON.parse(sessionStorage.getItem('pendingTourPackage') || 'null');
      if (currentUserId && savedPackage?.destination === searchTermFromUrl) {
        setSelectedPlaces(savedPackage.stops || []);
        setPlacesDestination(savedPackage.destination);
        setPackageDays(savedPackage.days || 3);
        setPackageBudget(savedPackage.budget || 'Moderate');
        sessionStorage.removeItem('pendingTourPackage');
      }
    } catch {
      sessionStorage.removeItem('pendingTourPackage');
    }

    return () => controller.abort();
  }, [location.search, currentUserId]);

  const handleChange = (e) => {
    if (e.target.id === 'searchTerm') {
      setSidebarData({ ...sidebarData, searchTerm: e.target.value });
    }
    if (e.target.id === 'sort') {
      const order = e.target.value || 'desc';
      setSidebarData({ ...sidebarData, sort: order });
    }
    if (e.target.id === 'category') {
      const category = e.target.value || '';
      setSidebarData({ ...sidebarData, category });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const urlParams = new URLSearchParams(location.search);
    if (sidebarData.searchTerm.trim()) urlParams.set('searchTerm', sidebarData.searchTerm.trim());
    else urlParams.delete('searchTerm');
    urlParams.set('sort', sidebarData.sort);
    if (sidebarData.category) urlParams.set('category', sidebarData.category);
    else urlParams.delete('category');
    setFiltersOpen(false);
    const searchQuery = urlParams.toString();
    navigate(`/search?${searchQuery}`);
  };

  const handleShowMore = async () => {
    try {
      const urlParams = new URLSearchParams(location.search);
      const searchTerm = urlParams.get('searchTerm') || '';
      const destinationSuggestions = getRegionalDestinationSuggestions(searchTerm);
      if (destinationSuggestions?.city) {
        urlParams.set('searchTerm', destinationSuggestions.city);
        urlParams.set('destinationOnly', 'true');
      }
      urlParams.set('startIndex', posts.length);
      urlParams.set('limit', '30');
      const res = await fetch(`/api/post/getposts?${urlParams.toString()}`);
      if (!res.ok) throw new Error('Could not load more travel diaries.');
      const data = await res.json();
      const morePosts = data.posts || [];
      setPosts((current) => [...current, ...morePosts]);
      setShowMore(morePosts.length === 30);
    } catch (error) {
      setSearchError(error.message);
    }
  };

  // Dynamic AI Discovery Handler: Discovers ANY place on Earth and builds its guide
  const handleDiscoverPlace = async (targetPlace) => {
    const placeToFind = (targetPlace || sidebarData.searchTerm || '').trim();
    if (!placeToFind) return;

    try {
      setDiscovering(true);
      setDiscoveryError(null);
      setCustomDiscoverPlace(placeToFind);
      const res = await fetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placeName: placeToFind }),
      });
      const data = await res.json();
      if (res.ok && data.post?.slug) {
        navigate(`/post/${data.post.slug}`);
      } else if (res.status === 401) {
        setDiscoveryError('Please sign in to discover and add a new place.');
      } else {
        setDiscoveryError(data.message || 'Could not discover this place. Please try another name.');
      }
    } catch (err) {
      setDiscoveryError('Network error while discovering destination. Please try again.');
    } finally {
      setDiscovering(false);
    }
  };

  const handlePlacesDiscovery = async () => {
    const destination = sidebarData.searchTerm.trim();
    if (!destination) {
      setPlacesError('Enter a destination first.');
      return;
    }

    setPlacesLoading(true);
    setPlacesError('');
    setPlaces([]);
    setNearbyPlaces([]);
    setWiderPlaces([]);
    setNearbyStations([]);
    setPlacesDestination(destination);
    try {
      const res = await fetch('/api/places/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load map place results.');
      if (!Array.isArray(data.places) || !Array.isArray(data.nearby) ||
        !Array.isArray(data.wider) || !Array.isArray(data.stations)) {
        throw new Error('Place discovery returned an invalid response. Please try again.');
      }
      setPlaces(data.places);
      setNearbyPlaces(data.nearby);
      setWiderPlaces(data.wider);
      setNearbyStations(data.stations);
    } catch (error) {
      setPlacesError(error.message || 'Could not load map place results. Please try again.');
    } finally {
      setPlacesLoading(false);
    }
  };

  const toggleSelectedPlace = (place) => {
    setSelectedPlaces((current) =>
      current.some((selected) => selected.id === place.id)
        ? current.filter((selected) => selected.id !== place.id)
        : current.length < 8 ? [...current, place] : current
    );
  };

  const handlePlaceDetails = async (place) => {
    if (expandedPlaceId === place.id) {
      setExpandedPlaceId('');
      return;
    }
    setExpandedPlaceId(place.id);
    if (placeDetails[place.id]) return;
    if (place.curatedDescription) {
      setPlaceDetails((current) => ({
        ...current,
        [place.id]: { description: place.curatedDescription, source: 'Travel Diaries curated' },
      }));
      return;
    }

    setDetailsLoadingId(place.id);
    try {
      const params = new URLSearchParams({ name: place.name });
      const response = await fetch(`/api/places/details?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not load place details.');
      setPlaceDetails((current) => ({ ...current, [place.id]: data }));
    } catch (error) {
      setPlaceDetails((current) => ({
        ...current,
        [place.id]: { error: error.message },
      }));
    } finally {
      setDetailsLoadingId('');
    }
  };

  const handleBuildTourPackage = async () => {
    if (selectedPlaces.length < 2) {
      setPackageError('Select at least two places to build a tour package.');
      return;
    }
    if (!currentUserId) {
      sessionStorage.setItem('pendingTourPackage', JSON.stringify({
        destination: placesDestination,
        days: Number(packageDays),
        budget: packageBudget,
        stops: selectedPlaces,
      }));
      navigate(`/sign-in?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`);
      return;
    }

    setBuildingPackage(true);
    setPackageError('');
    try {
      const stops = await Promise.all(selectedPlaces.map(async (place) => {
        let details = placeDetails[place.id] || {};
        if ((!details.description && !place.curatedDescription) || !details.imageUrl) {
          try {
            const params = new URLSearchParams({ name: place.name });
            const detailResponse = await fetch(`/api/places/details?${params.toString()}`);
            const detailData = await detailResponse.json();
            if (detailResponse.ok) details = { ...details, ...detailData };
          } catch (error) {
            console.warn(`Optional sourced details unavailable for ${place.name}`, error);
          }
        }
        return {
          placeId: place.id,
          name: place.name,
          address: place.address || '',
          type: place.type || '',
          lat: place.lat,
          lon: place.lon,
          description: details.description || place.curatedDescription || null,
          sourceUrl: details.sourceUrl || null,
          descriptionSource: details.description ? details.source : place.curatedDescription ? 'Travel Diaries' : null,
          imageUrl: details.imageUrl || null,
          imageSourceUrl: details.imageSourceUrl || null,
        };
      }));
      const response = await fetch('/api/trip/package', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: placesDestination || sidebarData.searchTerm,
          days: Number(packageDays),
          budget: packageBudget,
          stops,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not generate this tour package.');
      sessionStorage.removeItem('pendingTourPackage');
      navigate(tripPath(data));
    } catch (error) {
      setPackageError(error.message || 'Could not generate this tour package. Please try again.');
    } finally {
      setBuildingPackage(false);
    }
  };

  const activeSearchTerm = new URLSearchParams(location.search).get('searchTerm') || '';
  const suggestions = activeSearchTerm
    ? getRegionalDestinationSuggestions(
        activeSearchTerm,
        regionalPosts[0]?.state || posts.find((post) => post.state && post.state !== 'India')?.state
      )
    : null;
  const listedDestinations = [...posts, ...regionalPosts].flatMap((post) =>
    [post.title, post.slug].filter(Boolean).map((label) => label.toLowerCase())
  );
  const unlistedSuggestions = suggestions
    ? [...new Set([...suggestions.nearby, ...suggestions.circuit])].filter(
        (place) => !listedDestinations.some((label) => label.includes(place.toLowerCase()))
      )
    : [];
  const placeGroups = [
    { key: 'destination', title: `Within 25 km of ${placesDestination}`, items: places },
    { key: 'nearby', title: `Nearby · within 100 km`, items: nearbyPlaces },
    { key: 'wider', title: 'Wider region · over 100 km', items: widerPlaces },
  ].filter((group) => group.items.length > 0);
  const renderPlaceCard = (place) => (
    <article
      key={place.id}
      className='group flex min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-teal-700 sm:p-5'
    >
      <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300'>
        <HiLocationMarker className='h-5 w-5' aria-hidden='true' />
      </span>
      <div className='min-w-0 flex-1'>
        <h4 className='line-clamp-2 font-bold leading-snug text-slate-900 dark:text-white'>
          {place.name}
        </h4>
        {place.type && (
          <span className='mt-2 inline-flex rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'>
            {place.type}
          </span>
        )}
        {place.source && (
          <p className='mt-2 text-xs text-slate-500 dark:text-slate-400'>Data: {place.source}</p>
        )}
        {place.address && (
          <p className='mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300'>
            {place.address}
          </p>
        )}
        {Number.isFinite(place.distanceKm) && (
          <p className='mt-2 text-xs text-slate-500 dark:text-slate-400'>
            About {place.distanceKm} km direct from {placesDestination}; road distance may differ.
          </p>
        )}
        <div className='mt-4 flex flex-wrap items-center gap-2'>
          <label className='inline-flex cursor-pointer items-center gap-2 rounded-lg border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:text-teal-200'>
            <input
              type='checkbox'
              checked={selectedPlaces.some((selected) => selected.id === place.id)}
              disabled={
                !selectedPlaces.some((selected) => selected.id === place.id) &&
                selectedPlaces.length >= 8
              }
              onChange={() => toggleSelectedPlace(place)}
            />
            Add to tour
          </label>
          <button
            type='button'
            aria-expanded={expandedPlaceId === place.id}
            onClick={() => handlePlaceDetails(place)}
            className='rounded-lg px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-slate-800'
          >
            {expandedPlaceId === place.id ? 'Hide details' : 'Read about this place'}
          </button>
        </div>
        {expandedPlaceId === place.id && (
          <div className='mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/70 dark:text-slate-300'>
            {detailsLoadingId === place.id ? (
              <span className='inline-flex items-center gap-2'><Spinner size='xs' /> Loading description...</span>
            ) : placeDetails[place.id]?.description ? (
              <>
                <p>{placeDetails[place.id].description}</p>
                {placeDetails[place.id].sourceUrl ? (
                  <a
                    href={placeDetails[place.id].sourceUrl}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='mt-2 inline-block text-xs font-semibold text-sky-700 underline dark:text-sky-300'
                  >
                    Source: {placeDetails[place.id].source || 'Wikipedia'}
                  </a>
                ) : (
                  <p className='mt-2 text-xs'>Description: {placeDetails[place.id].source}</p>
                )}
              </>
            ) : (
              <p>{placeDetails[place.id]?.error || 'No sourced description is available for this place yet.'}</p>
            )}
          </div>
        )}
      </div>
    </article>
  );

  return (
    <div className='flex flex-col xl:flex-row min-h-screen'>
      {/* Sidebar Filters */}
      <div className='p-4 sm:p-6 border-b xl:border-r xl:w-80 shrink-0 border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40'>
        <button
          type='button'
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          className='xl:hidden w-full flex items-center justify-between gap-3 text-left font-semibold text-slate-800 dark:text-white'
        >
          <span>{filtersOpen ? 'Hide search filters' : 'Search & filters'}</span>
          <span className='text-xs font-normal text-slate-500 dark:text-slate-400'>
            {sidebarData.searchTerm ? `Searching: ${sidebarData.searchTerm}` : 'Tap to open'}
          </span>
        </button>
        <div className={`${filtersOpen ? 'block' : 'hidden'} xl:block ${filtersOpen ? 'mt-4 xl:mt-0' : ''}`}>
          <form className='flex flex-col gap-6' onSubmit={handleSubmit}>
          <div className='flex flex-col gap-2'>
            <label className='text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300'>
              Search Destination:
            </label>
            <TextInput
              placeholder='e.g. Varanasi, Jhansi, Goa...'
              id='searchTerm'
              type='text'
              value={sidebarData.searchTerm}
              onChange={handleChange}
            />
          </div>

          <div className='flex flex-col gap-2'>
            <label className='text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300'>
              Sort By:
            </label>
            <Select onChange={handleChange} value={sidebarData.sort} id='sort'>
              <option value='desc'>Latest Updates</option>
              <option value='asc'>Oldest</option>
            </Select>
          </div>

          <div className='flex flex-col gap-2'>
            <label className='text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300'>
              Travel Category:
            </label>
            <Select
              onChange={handleChange}
              value={sidebarData.category}
              id='category'
            >
              <option value=''>All Categories</option>
              <option value='adventure'>Adventure</option>
              <option value='nature'>Nature & Hills</option>
              <option value='heritage'>Heritage & Forts</option>
              <option value='historical'>Historical</option>
              <option value='culture'>Culture</option>
              <option value='spiritual'>Spiritual</option>
              <option value='uncategorized'>Uncategorized</option>
            </Select>
          </div>

          <Button type='submit' gradientDuoTone='purpleToPink'>
            Apply Filters
          </Button>
          </form>

        {/* Feature: AI Offbeat Place Explorer in Sidebar */}
        <div className='mt-8 pt-6 border-t border-slate-200 dark:border-slate-800'>
          <div className='flex items-center gap-2 text-teal-600 dark:text-teal-400 font-bold text-xs uppercase tracking-wider mb-2'>
            <HiSparkles className='w-4 h-4' /> AI Destination Explorer
          </div>
          <p className='text-xs text-slate-600 dark:text-slate-400 mb-3 leading-relaxed'>
            Want to visit a hidden village, waterfall, or offbeat place not yet in the community list?
          </p>
          <div className='flex flex-col gap-2'>
            <TextInput
              placeholder='e.g. Pachmarhi, Spiti, Ziro...'
              value={customDiscoverPlace}
              onChange={(e) => setCustomDiscoverPlace(e.target.value)}
              sizing='sm'
            />
            <Button
              size='xs'
              gradientDuoTone='tealToLime'
              disabled={discovering || !customDiscoverPlace.trim()}
              onClick={() => handleDiscoverPlace(customDiscoverPlace)}
            >
              {discovering ? <><Spinner size='xs' className='mr-1.5' /> Exploring...</> : '✨ Discover with AI'}
            </Button>
          </div>
        </div>
        </div>
      </div>

      {/* Main Results Container */}
      <div className='flex-1 min-w-0 p-4 sm:p-8 flex flex-col'>
        <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-6'>
          <h1 className='text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-white'>
            Destinations & Travel Diaries:
          </h1>
          {sidebarData.searchTerm && (
            <span className='px-3 py-1 bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 font-semibold text-xs rounded-full'>
              Searching for: {sidebarData.searchTerm}
            </span>
          )}
        </div>

        <button
          type='button'
          aria-expanded={showPlacesExplorer}
          onClick={() => setShowPlacesExplorer((visible) => !visible)}
          className='order-4 mb-5 self-start rounded-full border border-sky-200 px-4 py-2 text-sm font-semibold text-sky-800 transition-colors hover:bg-sky-50 dark:border-sky-800 dark:text-sky-200 dark:hover:bg-sky-950/40'
        >
          {showPlacesExplorer ? 'Hide nearby places & tour planning' : 'Explore nearby places & tour planning'}
        </button>
        {showPlacesExplorer && <section className='order-4 mb-7 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/25 sm:p-6'>
          <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
            <div>
              <h2 className='text-lg font-bold text-slate-900 dark:text-white'>Explore places beyond our diaries</h2>
              <p className='mt-1 text-sm text-slate-600 dark:text-slate-300'>
                Get a short list of notable sights, read sourced descriptions, and select stops for a route-based tour package.
              </p>
              <p className='mt-1 text-xs text-slate-500 dark:text-slate-400'>
                Nearby rail stations are shown separately and are not selectable as sightseeing stops.
              </p>
            </div>
            <span className='shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300'>
              External place listings
            </span>
          </div>
          <div className='mt-4 flex flex-col gap-3 sm:flex-row sm:items-center'>
            <Button
              type='button'
              color='blue'
              disabled={placesLoading || !sidebarData.searchTerm.trim()}
              onClick={handlePlacesDiscovery}
            >
              {placesLoading ? <><Spinner size='xs' className='mr-2' /> Finding places...</> : 'Find places'}
            </Button>
            <p className='text-xs text-slate-500 dark:text-slate-400'>
              Recommendations are separate from community travel stories.
            </p>
          </div>
          {placesError && (
            <p role='alert' className='mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'>
              {placesError}
            </p>
          )}
          {placesDestination && !placesLoading && !placesError &&
            placeGroups.length === 0 && nearbyStations.length === 0 && (
            <p className='mt-3 text-sm text-slate-600 dark:text-slate-300'>
              No map listings matched {placesDestination}. Try another destination.
            </p>
          )}
          {(placeGroups.length > 0 || nearbyStations.length > 0) && (
            <div className='mt-5 border-t border-sky-200 pt-4 dark:border-sky-900'>
              <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
                <h3 className='font-bold text-slate-900 dark:text-white'>
                  Recommended places and day trips around {placesDestination}
                </h3>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200'>
                    {placeGroups.reduce((total, group) => total + group.items.length, 0)} recommendations
                  </span>
                </div>
              </div>
              <p className='mb-4 text-xs text-slate-500 dark:text-slate-400'>
                Place popularity is a provider ranking signal, not verified visitor counts. Distances are approximate straight-line estimates.
              </p>
              <div className='space-y-6'>
                {placeGroups.map((group) => (
                  <section key={group.key}>
                    <div className='mb-3 flex items-center justify-between gap-2'>
                      <h4 className='font-semibold text-slate-800 dark:text-slate-100'>{group.title}</h4>
                      <span className='text-xs text-slate-500 dark:text-slate-400'>{group.items.length} places</span>
                    </div>
                    <div className='grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'>
                      {group.items.map(renderPlaceCard)}
                    </div>
                  </section>
                ))}
              </div>
              {nearbyStations.length > 0 && (
                <div className='mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/20'>
                  <h4 className='text-sm font-bold text-slate-900 dark:text-white'>Nearby rail stations</h4>
                  <div className='mt-2 flex flex-wrap gap-2'>
                    {nearbyStations.map((station) => (
                      <span
                        key={station.id}
                        className='rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      >
                        {station.name}
                        {Number.isFinite(station.distanceKm) ? ` · ${station.distanceKm} km` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className='mt-5 rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-teal-900 dark:bg-slate-900/70'>
                <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
                  <div>
                    <h3 className='font-bold text-slate-900 dark:text-white'>Build a tour package</h3>
                    <p className='mt-1 text-sm text-slate-600 dark:text-slate-300'>
                      {selectedPlaces.length} of 8 places selected · choose at least 2
                    </p>
                  </div>
                  <div className='grid grid-cols-2 gap-3 sm:w-auto'>
                    <label className='text-xs font-semibold text-slate-600 dark:text-slate-300'>
                      Days
                      <select
                        value={packageDays}
                        onChange={(event) => setPackageDays(event.target.value)}
                        className='mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white'
                      >
                        {Array.from({ length: 14 }, (_, index) => index + 1).map((day) => (
                          <option key={day} value={day}>{day} {day === 1 ? 'day' : 'days'}</option>
                        ))}
                      </select>
                    </label>
                    <label className='text-xs font-semibold text-slate-600 dark:text-slate-300'>
                      Budget
                      <select
                        value={packageBudget}
                        onChange={(event) => setPackageBudget(event.target.value)}
                        className='mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white'
                      >
                        <option>Budget</option>
                        <option>Moderate</option>
                        <option>Luxury</option>
                      </select>
                    </label>
                  </div>
                </div>
                {packageError && (
                  <p role='alert' className='mt-3 text-sm text-rose-700 dark:text-rose-300'>{packageError}</p>
                )}
                <Button
                  type='button'
                  className='mt-4 w-full sm:w-auto'
                  gradientDuoTone='tealToLime'
                  disabled={buildingPackage || selectedPlaces.length < 2}
                  onClick={handleBuildTourPackage}
                >
                  {buildingPackage
                    ? <><Spinner size='xs' className='mr-2' /> Building route and itinerary...</>
                    : currentUserId ? 'Generate and publish tour package' : 'Sign in to generate a tour package'}
                </Button>
                <p className='mt-2 text-xs text-slate-500 dark:text-slate-400'>
                  Published packages are public and can be found by future travelers.
                </p>
              </div>
              <p className='mt-4 flex flex-wrap items-center justify-end gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400'>
                <a
                  href='https://www.geoapify.com/'
                  target='_blank'
                  rel='noopener noreferrer'
                  className='font-medium underline decoration-slate-400 underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300'
                >
                  Geoapify
                </a>
                <span aria-hidden='true'>·</span>
                <span>Map data ©</span>
                <a
                  href='https://www.openstreetmap.org/copyright'
                  target='_blank'
                  rel='noopener noreferrer'
                  className='font-medium underline decoration-slate-400 underline-offset-2 hover:text-teal-700 dark:hover:text-teal-300'
                >
                  OpenStreetMap contributors
                </a>
              </p>
            </div>
          )}
        </section>}

        {searchError && (
          <p role='alert' className='mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'>
            {searchError}
          </p>
        )}
        {discoveryError && (
          <p role='alert' className='mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'>
            {discoveryError}
          </p>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div className='order-1 flex justify-center items-center py-20'>
            <Spinner size='xl' />
          </div>
        )}

        {/* AI Generating Animation Card when discovering a new place */}
        {discovering && (
          <div className='order-1 p-8 my-6 bg-gradient-to-r from-teal-800 to-emerald-800 text-white rounded-3xl shadow-xl text-center animate-pulse'>
            <HiSparkles className='w-10 h-10 mx-auto mb-3 text-teal-200 animate-spin' />
            <h3 className='text-xl sm:text-2xl font-black'>
              AI Travel Explorer is Generating Your Guide...
            </h3>
            <p className='text-sm text-teal-100 mt-2 max-w-xl mx-auto'>
              Calculating real GPS coordinates, plotting day-by-day checkpoints, direct trains & flights, and honest, transparent budget rates. Taking you there in a few seconds!
            </p>
          </div>
        )}

        {/* No Posts Found -> Prompt AI Discovery Card (Solving User Point 2) */}
        {!loading && posts.length === 0 && !discovering && (
          <div className='order-1 p-6 sm:p-10 my-6 bg-gradient-to-br from-teal-50 via-white to-emerald-50 dark:from-slate-900 dark:via-slate-850 dark:to-slate-900 border-2 border-dashed border-teal-300 dark:border-teal-800 rounded-3xl text-center shadow-lg'>
            <div className='w-16 h-16 bg-teal-100 dark:bg-teal-900/60 text-teal-600 dark:text-teal-300 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl shadow'>
              ✨
            </div>

            <h3 className='text-xl sm:text-2xl font-black text-slate-900 dark:text-white'>
              {sidebarData.searchTerm
                ? `No community diary for "${sidebarData.searchTerm}" yet`
                : 'No destinations found'}
            </h3>

            <p className='text-slate-600 dark:text-slate-300 text-sm mt-2 max-w-xl mx-auto leading-relaxed'>
              India and the world have thousands of beautiful hidden places. If a place isn&apos;t in our database yet, our AI Travel Engine can locate it right now, calculate exact roads, direct trains & flights, and generate a complete interactive trip guide!
            </p>

            {sidebarData.searchTerm && (
              <div className='mt-6'>
                <button
                  onClick={() => handleDiscoverPlace(sidebarData.searchTerm)}
                  disabled={discovering}
                  className='inline-flex items-center gap-2.5 px-6 py-3.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-extrabold text-sm rounded-2xl shadow-xl hover:scale-105 transition-all'
                >
                  <HiSparkles className='w-5 h-5' />
                  <span>Generate Live Guide for {sidebarData.searchTerm}</span>
                  <HiArrowRight className='w-4 h-4' />
                </button>
              </div>
            )}

          </div>
        )}

        {/* Results Grid */}
        {!loading && posts && posts.length > 0 && (
          <div className='order-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 2xl:grid-cols-3 gap-6'>
            {posts.map((post) => (
              <PostCard key={post._id} post={post} />
            ))}
          </div>
        )}

        {!loading && regionalPosts.length > 0 && (
          <section className='order-1 mt-10'>
            <h2 className='text-xl font-bold text-slate-900 dark:text-white mb-2'>
              More community diaries in {regionalPosts[0].state}
            </h2>
            <p className='text-sm text-slate-500 dark:text-slate-400 mb-5'>
              These are other destinations in the same state, not necessarily nearby.
            </p>
            <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 2xl:grid-cols-3 gap-6'>
              {regionalPosts.map((post) => <PostCard key={post._id} post={post} />)}
            </div>
          </section>
        )}

        {!loading && unlistedSuggestions.length > 0 && (
          <section className='order-3 mt-10 rounded-2xl border border-teal-200 bg-teal-50/70 p-5 dark:border-teal-900 dark:bg-teal-950/30 sm:p-6'>
            <div className='flex items-center gap-2 text-teal-800 dark:text-teal-200 font-bold'>
              <HiLocationMarker className='h-5 w-5' />
              <h2 className='text-lg sm:text-xl'>Build a wider trip around {suggestions.state}</h2>
            </div>
            <p className='mt-2 text-sm text-slate-600 dark:text-slate-300'>
              These are regional planning ideas, not traveler-verified guides. Some circuit stops are far apart, so check travel times before combining them.
            </p>
            {suggestions.nearby.length > 0 && (
              <div className='mt-5'>
                <h3 className='mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300'>
                  Around {activeSearchTerm}
                </h3>
                <div className='flex flex-wrap gap-2'>
                  {suggestions.nearby.filter((place) => unlistedSuggestions.includes(place)).map((place) => (
                    <button
                      key={place}
                      type='button'
                      onClick={() => handleDiscoverPlace(place)}
                      disabled={discovering}
                      className='rounded-full border border-teal-300 bg-white px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-60 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-200'
                    >
                      {place} · AI guide
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className='mt-5'>
              <h3 className='mb-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300'>
                Wider {suggestions.state} circuit
              </h3>
              <div className='flex flex-wrap gap-2'>
                {suggestions.circuit.filter((place) => unlistedSuggestions.includes(place)).map((place) => (
                  <button
                    key={place}
                    type='button'
                    onClick={() => handleDiscoverPlace(place)}
                    disabled={discovering}
                    className='rounded-full border border-teal-300 bg-white px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-60 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-200'
                  >
                    {place} · AI guide
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        <section
          className={`${sidebarData.searchTerm.trim() ? '' : 'hidden'} order-2 mt-10 rounded-2xl border border-violet-200 bg-violet-50/70 p-5 dark:border-violet-900 dark:bg-violet-950/25 sm:p-6`}
        >
          <div className='flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between'>
            <div>
              <h2 className='text-lg font-bold text-slate-900 dark:text-white'>
                Saved tour packages{sidebarData.searchTerm ? ` containing ${sidebarData.searchTerm}` : ''}
              </h2>
              <p className='mt-1 text-sm text-slate-600 dark:text-slate-300'>
                Community-created routes are reusable and may include different combinations of stops.
              </p>
            </div>
            <span className='shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-800 dark:bg-slate-900 dark:text-violet-200'>
              {tourPackages.length} saved
            </span>
          </div>
          {tourPackagesLoading && <p className='mt-4 text-sm text-slate-500'>Looking for saved packages...</p>}
          {tourPackagesError && (
            <p role='alert' className='mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'>
              {tourPackagesError}
            </p>
          )}
          {!tourPackagesLoading && !tourPackagesError && tourPackages.length === 0 && sidebarData.searchTerm && (
            <p className='mt-4 text-sm text-slate-600 dark:text-slate-300'>
              No saved package includes this destination yet. Select places below to create the first one.
            </p>
          )}
          {tourPackages.length > 0 && (
            <div className='mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'>
              {tourPackages.map((tourPackage) => (
                <article key={tourPackage.shareId} className='rounded-2xl border border-violet-200 bg-white p-4 shadow-sm dark:border-violet-900 dark:bg-slate-900'>
                  <p className='text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300'>
                    {tourPackage.days} {tourPackage.days === 1 ? 'day' : 'days'} · {tourPackage.budget} budget
                  </p>
                  <h3 className='mt-2 font-bold text-slate-900 dark:text-white'>{tourPackage.title}</h3>
                  <p className='mt-1 text-xs text-slate-500 dark:text-slate-400'>
                    By @{tourPackage.creator} · {tourPackage.destination}
                  </p>
                  <div className='mt-3 flex flex-wrap gap-1.5'>
                    {tourPackage.stops.map((stop) => (
                      <span key={stop.name} className='rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200'>
                        {stop.name}
                      </span>
                    ))}
                  </div>
                  {Number.isFinite(tourPackage.routeDistanceKm) && (
                    <p className='mt-3 text-xs text-slate-500 dark:text-slate-400'>
                      Approx. {tourPackage.routeDistanceKm} km selected driving route
                    </p>
                  )}
                  <Button
                    type='button'
                    size='sm'
                    color='light'
                    className='mt-4 w-full'
                    onClick={() => navigate(tripPath(tourPackage))}
                  >
                    View package
                  </Button>
                </article>
              ))}
            </div>
          )}
          {tourPackages.length > 0 && (
            <p className='mt-4 text-[11px] text-slate-500 dark:text-slate-400'>
              Place data: Geoapify · Map data © OpenStreetMap contributors.
            </p>
          )}
        </section>

        {/* Show More Button */}
        {showMore && (
          <div className='order-1 text-center mt-8'>
            <button
              onClick={handleShowMore}
              className='px-6 py-2.5 bg-slate-200 dark:bg-slate-700 hover:bg-teal-600 hover:text-white rounded-xl text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 transition-colors shadow-sm'
            >
              Load More Destinations
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
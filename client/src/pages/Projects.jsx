import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import PostCard from '../components/PostCard';
import { Spinner, TextInput } from 'flowbite-react';
import { AiOutlineSearch } from 'react-icons/ai';

const CATEGORIES = [
  { key: '', label: 'All Types' },
  { key: 'adventure', label: 'Adventure' },
  { key: 'nature', label: 'Nature' },
  { key: 'historical', label: 'Historical' },
  { key: 'spiritual', label: 'Spiritual' },
];

const HERO_DESTINATIONS = [
  {
    name: 'North India',
    image: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&q=80&w=800',
    description: 'Majestic Himalayas & Sacred Valleys',
  },
  {
    name: 'South India',
    image: 'https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&q=80&w=800',
    description: 'Lush Backwaters & Tropical Paradise',
  },
  {
    name: 'West India',
    image: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&q=80&w=800',
    description: 'Royal Deserts & Coastal Beaches',
  },
  {
    name: 'East India',
    image: 'https://images.unsplash.com/photo-1616843413587-9e3a37f7bbd8?auto=format&fit=crop&q=80&w=800',
    description: 'Cloudy Hills & Cultural Heritage',
  },
];

export default function Destinations() {
  const { currentUser } = useSelector((state) => state.user);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [subEmail, setSubEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [subLoading, setSubLoading] = useState(false);
  const [subMsg, setSubMsg] = useState(null);
  const [searchError, setSearchError] = useState('');
  const resultsRef = useRef(null);
  const navigate = useNavigate();
  
  const searchTermFromUrl = searchParams.get('searchTerm') || '';
  const activeRegion = searchParams.get('region') || '';
  const activeCategory = searchParams.get('category') || '';

  useEffect(() => {
    const controller = new AbortController();
    const fetchPosts = async () => {
      setLoading(true);
      setSearchError('');
      const urlParams = new URLSearchParams();
      if (activeCategory) urlParams.set('category', activeCategory);
      if (activeRegion) urlParams.set('region', activeRegion);
      if (searchTermFromUrl) urlParams.set('searchTerm', searchTermFromUrl);
      urlParams.set('limit', '30');
      urlParams.set('t', Date.now()); // Cache buster

      const apiUrl = `/api/post/getposts?${urlParams.toString()}`;
      try {
        const res = await fetch(apiUrl, { signal: controller.signal });
        if (!res.ok) throw new Error('Could not load destinations right now.');
        const data = await res.json();
        setPosts(data.posts || []);
      } catch (err) {
        if (err.name !== 'AbortError') setSearchError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchPosts();
    return () => controller.abort();
  }, [activeCategory, activeRegion, searchTermFromUrl]); 

  useEffect(() => {
    if (!searchTermFromUrl || loading) return;
    window.requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading, searchTermFromUrl]);

  const handleCategoryChange = (cat) => {
    const newParams = new URLSearchParams(searchParams);
    if (cat) newParams.set('category', cat);
    else newParams.delete('category');
    setSearchParams(newParams);
  };

  const handleRegionClick = (region) => {
    const newParams = new URLSearchParams(); // Start fresh for region navigation
    newParams.set('region', region);
    setSearchParams(newParams);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const term = e.target.search.value;
    const newParams = new URLSearchParams(searchParams);
    if (term) newParams.set('searchTerm', term);
    else newParams.delete('searchTerm');
    navigate(`/search?${newParams.toString()}`);
  };

  return (
    <div className='min-h-screen'>
      {/* Hero Section */}
      <section className={`bg-slate-950 ${searchTermFromUrl ? 'py-10 sm:py-12' : 'py-20'} px-4 relative overflow-hidden`}>
        <div className='absolute inset-0 bg-[url("https://www.transparenttextures.com/patterns/carbon-fibre.png")] opacity-10'></div>
        <div className='max-w-7xl mx-auto relative z-10'>
          <div className={`text-center ${searchTermFromUrl ? 'mb-0' : 'mb-16'}`}>
            {!searchTermFromUrl && <p className='text-xs font-semibold tracking-[0.4em] uppercase text-teal-400 mb-4'>
              The Grand Tour of India
            </p>}
            {!searchTermFromUrl && <h1 className='text-4xl sm:text-6xl font-black text-white mb-6'>
              Find Your <span className='text-transparent bg-clip-text bg-gradient-to-r from-teal-400 to-emerald-400'>Adventure</span>
            </h1>}
            
            {/* Main Search Bar */}
            <form onSubmit={handleSearchSubmit} className='max-w-xl mx-auto relative group'>
              <TextInput
                type='text'
                name='search'
                placeholder='Search cities, regions or landmarks...'
                className='w-full'
                defaultValue={searchTermFromUrl}
                icon={AiOutlineSearch}
              />
              <button className='absolute right-2 top-1/2 -translate-y-1/2 bg-teal-600 hover:bg-teal-700 text-white px-6 py-1.5 rounded-lg text-sm font-bold transition-all'>
                Search
              </button>
            </form>
          </div>

          {/* Region Cards */}
          {!searchTermFromUrl && <div className='grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6'>
            {HERO_DESTINATIONS.map((region) => (
              <div 
                key={region.name} 
                onClick={() => handleRegionClick(region.name)}
                className={`group relative h-[280px] rounded-2xl overflow-hidden cursor-pointer transition-all duration-500 hover:scale-[1.02] hover:shadow-2xl hover:shadow-teal-500/20 ${activeRegion === region.name ? 'ring-4 ring-teal-500' : ''}`}
              >
                <img
                  src={region.image}
                  alt={region.name}
                  className='w-full h-full object-cover transition-transform duration-700 group-hover:scale-110'
                />
                <div className='absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent'></div>
                <div className='absolute bottom-6 left-6'>
                  <h3 className='text-2xl font-black text-white mb-1'>{region.name}</h3>
                  <p className='text-xs text-teal-400 font-medium tracking-wide uppercase'>{region.description}</p>
                </div>
              </div>
            ))}
          </div>}
        </div>
      </section>

      {/* Filter Tabs + Posts */}
      <section ref={resultsRef} className='max-w-7xl mx-auto px-4 py-10 sm:py-16 scroll-mt-20'>
        {/* Category Tabs */}
        <div className='flex items-center justify-between flex-wrap gap-4 mb-12 border-b border-slate-200 dark:border-slate-800 pb-6'>
          <div className='flex flex-wrap gap-2'>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                onClick={() => handleCategoryChange(cat.key)}
                className={`px-6 py-2.5 text-xs font-bold tracking-widest uppercase rounded-full transition-all duration-300 ${
                  activeCategory === cat.key
                    ? 'bg-teal-600 text-white shadow-lg shadow-teal-500/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          {activeRegion && (
            <button 
              onClick={() => setSearchParams({})}
              className='text-xs font-bold text-red-500 hover:underline uppercase tracking-widest'
            >
              Clear Filters ✕
            </button>
          )}
        </div>

        {/* Results Info */}
        {searchError && (
          <p role='alert' className='mb-6 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'>
            {searchError}
          </p>
        )}
        {(searchTermFromUrl || activeCategory) && !loading && (
          <p className='text-sm text-slate-500 mb-8 italic'>
            Showing results for: <span className='text-teal-600 font-bold'>{searchTermFromUrl || activeCategory}</span>
          </p>
        )}

        {/* Posts Grid */}
        {loading ? (
          <div className='flex flex-col items-center justify-center py-32'>
            <Spinner size='xl' />
            <p className='mt-4 text-slate-500 font-medium animate-pulse'>Gathering stories...</p>
          </div>
        ) : posts.length === 0 ? (
          <div className='text-center py-32 bg-slate-50 dark:bg-slate-900/50 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800'>
            <div className='text-5xl mb-6'>🏜️</div>
            <p className='text-2xl font-bold text-slate-800 dark:text-white mb-2'>No destinations found</p>
            <p className='text-slate-500 max-w-md mx-auto'>We have not shared stories from this area yet. Why not be the first to write one?</p>
            <Link
              to='/create-post'
              className='mt-8 inline-block px-8 py-3 bg-teal-600 text-white font-bold rounded-full hover:bg-teal-700 transition-all'
            >
              Share a Story
            </Link>
          </div>
        ) : (
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-10'>
            {posts.map((post) => (
              <PostCard key={post._id} post={post} />
            ))}
          </div>
        )}
      </section>

      {/* Honest Newsletter / Community CTA */}
      <section className='bg-teal-600 py-20 px-4'>
        <div className='max-w-4xl mx-auto text-center'>
          <h2 className='text-3xl sm:text-4xl font-black text-white mb-4 italic'>
            &quot;The world is a book, and those who do not travel read only one page.&quot;
          </h2>
          <p className='text-teal-100 text-base sm:text-lg mb-8 font-medium max-w-xl mx-auto leading-relaxed'>
            Get honest, traveler-verified Indian destination guides, real budgets & scenic route plans delivered straight to your inbox. No spam, ever.
          </p>
          {subscribed ? (
            <div className='inline-flex items-center gap-2 bg-white/20 backdrop-blur-md px-6 py-3 rounded-full text-white font-bold text-sm'>
              <span>✓ Welcome aboard! You are subscribed to honest travel stories ✈️</span>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!subEmail.trim()) return;
                setSubLoading(true);
                setSubMsg(null);
                try {
                  const res = await fetch('/api/newsletter/subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      email: subEmail.trim(),
                      name: currentUser?.username || '',
                      source: 'destinations'
                    }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (res.ok) {
                    setSubscribed(true);
                    setSubEmail('');
                  } else {
                    setSubMsg(data.message || 'Could not subscribe right now.');
                  }
                } catch {
                  setSubMsg('Network error, please try again.');
                } finally {
                  setSubLoading(false);
                }
              }}
              className='flex flex-col sm:flex-row gap-3 justify-center max-w-md mx-auto'
            >
              <input 
                type='email' 
                required
                placeholder='Enter your email address'
                value={subEmail}
                onChange={(e) => setSubEmail(e.target.value)}
                className='px-6 py-3.5 rounded-full bg-white/10 border border-white/20 text-white placeholder:text-teal-100/60 focus:outline-none focus:ring-2 focus:ring-white w-full text-sm'
              />
              <button 
                type='submit'
                disabled={subLoading}
                className='px-8 py-3.5 bg-white text-teal-700 font-bold rounded-full hover:bg-teal-50 transition-all shadow-xl text-sm whitespace-nowrap disabled:opacity-50'
              >
                {subLoading ? 'Subscribing...' : 'Subscribe Free'}
              </button>
            </form>
          )}
          {subMsg && <p className='text-xs text-rose-200 mt-2 font-medium'>{subMsg}</p>}
        </div>
      </section>
    </div>
  );
}

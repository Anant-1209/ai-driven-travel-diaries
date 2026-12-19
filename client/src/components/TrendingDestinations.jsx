import { Link } from 'react-router-dom';

const DEFAULT_FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&q=80&w=800';

const DESTINATION_HIGHLIGHTS = [
  {
    title: 'Rann of Kutch',
    subtitle: 'The Great White Desert',
    image: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Rann_of_Kutch_-_White_Desert.jpg',
    category: 'adventure',
    slug: 'kutch',
    size: 'large',
  },
  {
    title: 'Varanasi',
    subtitle: 'Spiritual Heart of India',
    image: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&q=80&w=1200',
    category: 'spiritual',
    slug: 'varanasi',
    size: 'medium',
  },
  {
    title: 'Leh-Ladakh',
    subtitle: 'Land of High Passes',
    image: 'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&q=80&w=1200',
    category: 'adventure',
    slug: 'leh-ladakh',
    size: 'medium',
  },
  {
    title: 'Munnar',
    subtitle: 'Misty Tea Gardens',
    image: 'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?auto=format&fit=crop&q=80&w=1200',
    category: 'nature',
    slug: 'munnar',
    size: 'small',
  },
  {
    title: 'Jaipur',
    subtitle: 'The Pink City',
    image: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&q=80&w=1200',
    category: 'historical',
    slug: 'jaipur',
    size: 'small',
  },
  {
    title: 'Goa',
    subtitle: 'Sun, Sand & Spice',
    image: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&q=80&w=1200',
    category: 'nature',
    slug: 'goa',
    size: 'small',
  },
  {
    title: 'Mumbai',
    subtitle: 'Gateway to India',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Mumbai_Bandra-Worli_Sea_Link.jpg/1280px-Mumbai_Bandra-Worli_Sea_Link.jpg',
    category: 'heritage',
    slug: 'mumbai',
    size: 'small',
  },
  {
    title: 'Bengaluru',
    subtitle: 'Garden City & Culture',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/UB_City_towers%2C_Bangalore_%282025%29.jpg/1280px-UB_City_towers%2C_Bangalore_%282025%29.jpg',
    category: 'culture',
    slug: 'bangalore',
    size: 'small',
  },
  {
    title: 'Pune',
    subtitle: 'Forts & Maratha History',
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Pune_West_skyline_-_March_2017.jpg/1280px-Pune_West_skyline_-_March_2017.jpg',
    category: 'historical',
    slug: 'pune',
    size: 'small',
  },
];

export default function TrendingDestinations() {
  return (
    <section className='py-16 bg-slate-100 dark:bg-slate-900/50'>
      <div className='max-w-7xl mx-auto px-4'>
        {/* Section Header */}
        <div className='flex items-center justify-between mb-10'>
          <div>
            <p className='text-xs font-semibold tracking-[0.2em] uppercase text-teal-600 dark:text-teal-400 mb-2'>
              Where to go next
            </p>
            <h2 className='text-3xl sm:text-4xl font-extrabold text-slate-800 dark:text-white tracking-tight'>
              Trending Destinations
            </h2>
          </div>
          <Link
            to='/destinations'
            className='hidden sm:block text-xs font-semibold tracking-widest uppercase text-slate-600 dark:text-slate-300 hover:text-teal-600 transition-colors border-b-2 border-transparent hover:border-teal-600 pb-1'
          >
            View All
          </Link>
        </div>

        {/* Bento Grid Layout */}
        <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-[200px] sm:auto-rows-[220px]'>
          {DESTINATION_HIGHLIGHTS.map((dest, idx) => {
            const rowSpan = dest.size === 'large' ? 'sm:row-span-2' : '';
            const colSpan = dest.size === 'large' ? 'sm:col-span-1' : '';

            return (
              <Link
                key={idx}
                to={`/post/${dest.slug}`}
                className={`destination-card ${rowSpan} ${colSpan} cursor-pointer`}
              >
                <img
                  src={dest.image}
                  alt={dest.title}
                  loading='lazy'
                  referrerPolicy='no-referrer'
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = DEFAULT_FALLBACK_IMAGE;
                  }}
                  className='w-full h-full object-cover transition-transform duration-500 hover:scale-105'
                />
                <div className='overlay'></div>
                <div className='card-content'>
                  <span className={`badge badge-${dest.category} mb-2`}>
                    {dest.category}
                  </span>
                  <h3 className='text-xl sm:text-2xl font-bold leading-tight'>{dest.title}</h3>
                  <p className='text-sm text-white/80 mt-1'>{dest.subtitle}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

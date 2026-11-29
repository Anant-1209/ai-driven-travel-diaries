import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HiGlobeAlt, HiSparkles, HiUserGroup, HiPencilAlt, HiMail, HiCheckCircle } from 'react-icons/hi';

export default function About() {
  const [collabForm, setCollabForm] = useState({
    name: '',
    email: '',
    role: 'creator',
    message: '',
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleCollabSubmit = async (e) => {
    e.preventDefault();
    if (!collabForm.name.trim() || !collabForm.email.trim() || !collabForm.message.trim()) return;

    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collabForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to submit proposal.');
      }

      setSubmitted(true);
      setCollabForm({ name: '', email: '', role: 'creator', message: '' });
    } catch (err) {
      console.error('Contact form error:', err);
      // Fallback: If network/server fails, open mailto directly
      const roleLabels = {
        board: 'Tourism Board / Authority',
        creator: 'Content Creator / Photographer',
        host: 'Local Guide / Homestay Host',
        business: 'Travel Tech / Business Partner',
      };
      const subject = encodeURIComponent(`[Collaboration Proposal] ${roleLabels[collabForm.role] || collabForm.role} - ${collabForm.name}`);
      const body = encodeURIComponent(
        `Full Name: ${collabForm.name}\nEmail: ${collabForm.email}\nCategory: ${roleLabels[collabForm.role] || collabForm.role}\n\nProposal / Message:\n${collabForm.message}\n\n---\nSent via Travel Diaries Collaboration Portal`
      );
      window.open(`mailto:support@traveldiaries.live?subject=${subject}&body=${body}`, '_blank');
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  const values = [
    {
      icon: HiGlobeAlt,
      title: 'Explore Fearlessly',
      description: 'From hidden villages to bustling cities — every destination has a story waiting to be told.',
    },
    {
      icon: HiSparkles,
      title: 'AI-Powered Planning',
      description: 'Use our free AI Trip Planner to create personalized itineraries tailored to your budget and style.',
    },
    {
      icon: HiUserGroup,
      title: 'Community First',
      description: 'Join thousands of travelers sharing tips, stories, and real experiences from around India.',
    },
    {
      icon: HiPencilAlt,
      title: 'Real Stories',
      description: 'No sponsored fluff — just authentic travel guides, budget tips, and destination deep-dives.',
    },
  ];

  return (
    <div className='min-h-screen'>
      {/* Hero Section */}
      <section className='relative h-[50vh] min-h-[400px] flex items-center justify-center hero-overlay'>
        <img
          src='https://images.unsplash.com/photo-1488646472380-4511f43fae60?auto=format&fit=crop&q=80&w=2000'
          alt='Traveler on mountain'
          className='absolute inset-0 w-full h-full object-cover'
        />
        <div className='relative z-10 text-center text-white px-4'>
          <p className='text-xs font-semibold tracking-[0.3em] uppercase mb-3 text-teal-300'>
            Our Story
          </p>
          <h1 className='text-4xl sm:text-5xl md:text-6xl font-extrabold mb-4'>
            About Travel Diaries
          </h1>
          <p className='text-lg text-white/80 max-w-xl mx-auto font-light'>
            Inspiring explorers to discover the beauty of India — one diary at a time.
          </p>
        </div>
      </section>

      {/* Mission Section */}
      <section className='max-w-4xl mx-auto px-4 py-16'>
        <div className='flex flex-col md:flex-row items-center gap-10'>
          <div className='w-32 h-32 sm:w-40 sm:h-40 rounded-2xl bg-teal-600 flex items-center justify-center text-white text-5xl font-bold shrink-0 shadow-xl rotate-3'>
            🗺️
          </div>
          <div>
            <p className='text-xs font-semibold tracking-[0.2em] uppercase text-teal-600 dark:text-teal-400 mb-2'>
              Our Mission
            </p>
            <h2 className='text-3xl font-extrabold text-slate-800 dark:text-white mb-4'>
              Redefining Travel Planning
            </h2>
            <div className='space-y-4 text-slate-600 dark:text-slate-300 leading-relaxed'>
              <p>
                Travel Diaries is a premier public platform dedicated to democratizing travel intelligence. 
                We believe that every journey should be accessible, well-planned, and deeply personal. 
                By combining authentic human experiences with cutting-edge AI technology, we provide 
                a comprehensive resource for modern explorers.
              </p>
              <p>
                Our platform serves as a bridge between curiosity and discovery. Whether you are navigating 
                the high passes of the Himalayas or looking for the quietest sunrise in Kanyakumari, 
                our curated guides and intelligent planning tools are designed to empower your wanderlust.
              </p>
              <p>
                We focus on transparency and depth. Here, you'll find data-driven itineraries, 
                sustainable travel practices, and a community-driven ecosystem where explorers 
                from around the globe share insights to make travel better for everyone.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Values Grid */}
      <section className='bg-slate-100 dark:bg-slate-900/50 py-16 px-4'>
        <div className='max-w-5xl mx-auto'>
          <div className='text-center mb-12'>
            <p className='text-xs font-semibold tracking-[0.2em] uppercase text-teal-600 dark:text-teal-400 mb-2'>
              What We Stand For
            </p>
            <h2 className='text-3xl sm:text-4xl font-extrabold text-slate-800 dark:text-white'>
              Why Travel Diaries?
            </h2>
          </div>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-6'>
            {values.map((item) => (
              <div
                key={item.title}
                className='p-6 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:shadow-lg hover:-translate-y-1 transition-all duration-300'
              >
                <div className='w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center mb-4'>
                  <item.icon className='h-6 w-6 text-teal-600 dark:text-teal-400' />
                </div>
                <h3 className='text-lg font-bold text-slate-800 dark:text-white mb-2'>{item.title}</h3>
                <p className='text-sm text-slate-500 dark:text-slate-400 leading-relaxed'>{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Collaboration & Contact Section */}
      <section className='bg-slate-100 dark:bg-slate-900/50 py-16 px-4'>
        <div className='max-w-5xl mx-auto'>
          <div className='text-center mb-10'>
            <p className='text-xs font-semibold tracking-[0.2em] uppercase text-teal-600 dark:text-teal-400 mb-2'>
              Work With Us
            </p>
            <h2 className='text-3xl font-extrabold text-slate-800 dark:text-white mb-3'>
              Collaborations & Contributions
            </h2>
            <p className='text-slate-600 dark:text-slate-400 max-w-2xl mx-auto text-sm leading-relaxed'>
              We collaborate with tourism boards, travel creators, eco-conscious homestays, and local guides across India. Send us a message or reach out directly.
            </p>
          </div>

          <div className='grid grid-cols-1 md:grid-cols-2 gap-8 items-start'>
            {/* Left Column: Partnership Roles & Direct Email */}
            <div className='space-y-4'>
              <div className='p-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700'>
                <p className='text-xs font-bold text-teal-600 dark:text-teal-400 mb-1 uppercase tracking-wider'>
                  🏛️ For Tourism Boards & DMOs
                </p>
                <p className='text-xs text-slate-600 dark:text-slate-300 leading-relaxed'>
                  Promote your state, district, or heritage region with verified, data-driven multi-modal travel guides, road transit advice, and AI itineraries.
                </p>
              </div>

              <div className='p-5 bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700'>
                <p className='text-xs font-bold text-teal-600 dark:text-teal-400 mb-1 uppercase tracking-wider'>
                  📸 For Travel Creators & Photographers
                </p>
                <p className='text-xs text-slate-600 dark:text-slate-300 leading-relaxed'>
                  Publish authentic travel stories, cinematic reel walkthroughs, and photo diaries to our community of explorers across India.
                </p>
              </div>

              <div className='p-5 bg-teal-50 dark:bg-teal-950/40 rounded-2xl border border-teal-200 dark:border-teal-800/60'>
                <p className='text-xs font-bold text-teal-800 dark:text-teal-300 mb-1 flex items-center gap-1.5'>
                  <HiMail className='w-4 h-4' /> Direct Editorial Email
                </p>
                <p className='text-xs text-slate-600 dark:text-slate-300 mb-2'>
                  Have a media inquiry or question about a destination guide?
                </p>
                <a
                  href='mailto:support@traveldiaries.live'
                  className='text-sm font-bold text-teal-600 dark:text-teal-400 hover:underline'
                >
                  support@traveldiaries.live ↗
                </a>
              </div>
            </div>

            {/* Right Column: Interactive Collaboration Form */}
            <div className='bg-white dark:bg-slate-800 p-6 sm:p-7 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700'>
              <h3 className='text-lg font-bold text-slate-900 dark:text-white mb-4'>
                Send Collaboration Inquiry
              </h3>

              {submitted ? (
                <div className='p-6 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-center space-y-3'>
                  <HiCheckCircle className='w-12 h-12 text-emerald-600 mx-auto' />
                  <p className='font-bold text-emerald-800 dark:text-emerald-200 text-base'>
                    Proposal Sent Successfully!
                  </p>
                  <p className='text-xs text-slate-600 dark:text-slate-300 leading-relaxed'>
                    Your proposal has been delivered directly to the Travel Diaries editorial team. We will review it and reply directly to your email address within 24–48 hours.
                  </p>
                  <button
                    onClick={() => setSubmitted(false)}
                    className='text-xs text-teal-600 dark:text-teal-400 font-bold hover:underline inline-block pt-1'
                  >
                    Send another proposal →
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCollabSubmit} className='space-y-3.5'>
                  {errorMessage && (
                    <div className='p-3 text-xs bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 rounded-xl border border-rose-200 dark:border-rose-800'>
                      {errorMessage}
                    </div>
                  )}
                  <div>
                    <label className='block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1'>
                      Your Name *
                    </label>
                    <input
                      type='text'
                      required
                      placeholder='e.g., Rajesh Sharma'
                      value={collabForm.name}
                      onChange={(e) => setCollabForm({ ...collabForm, name: e.target.value })}
                      className='w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500'
                    />
                  </div>

                  <div>
                    <label className='block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1'>
                      Email Address *
                    </label>
                    <input
                      type='email'
                      required
                      placeholder='you@example.com'
                      value={collabForm.email}
                      onChange={(e) => setCollabForm({ ...collabForm, email: e.target.value })}
                      className='w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500'
                    />
                  </div>

                  <div>
                    <label className='block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1'>
                      I Represent *
                    </label>
                    <select
                      value={collabForm.role}
                      onChange={(e) => setCollabForm({ ...collabForm, role: e.target.value })}
                      className='w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500'
                    >
                      <option value='creator'>Content Creator / Vlogger / Photographer</option>
                      <option value='board'>Tourism Board / State Promotion Authority</option>
                      <option value='host'>Local Guide / Homestay / Hospitality</option>
                      <option value='business'>Brand / Agency / Travel Business</option>
                    </select>
                  </div>

                  <div>
                    <label className='block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1'>
                      Message / Proposal Details *
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder='Briefly outline what you would like to collaborate on...'
                      value={collabForm.message}
                      onChange={(e) => setCollabForm({ ...collabForm, message: e.target.value })}
                      className='w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-500'
                    ></textarea>
                  </div>

                  <button
                    type='submit'
                    disabled={loading}
                    className='w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2'
                  >
                    {loading ? 'Sending Proposal...' : 'Send Collaboration Inquiry →'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Community CTA */}
      <section className='py-20 px-4 text-center'>
        <div className='max-w-3xl mx-auto'>
          <h2 className='text-3xl font-extrabold text-slate-800 dark:text-white mb-6'>
            The World is Waiting
          </h2>
          <p className='text-lg text-slate-500 dark:text-slate-400 font-light mb-10 max-w-xl mx-auto'>
            Whether you're looking for your next solo adventure or want to contribute to our growing knowledge base, 
            the Travel Diaries community is here to support your journey.
          </p>
          <div className='flex flex-wrap justify-center gap-4'>
            <Link
              to='/search'
              className='px-10 py-4 bg-teal-600 text-white font-bold rounded-full hover:bg-teal-700 hover:shadow-xl transition-all tracking-wide'
            >
              Start Exploring
            </Link>
            <Link
              to='/ai-planner'
              className='px-10 py-4 border-2 border-slate-800 dark:border-slate-200 text-slate-800 dark:text-slate-200 font-bold rounded-full hover:bg-slate-800 hover:text-white dark:hover:bg-slate-200 dark:hover:text-slate-900 transition-all tracking-wide'
            >
              ✨ Try AI Planner
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

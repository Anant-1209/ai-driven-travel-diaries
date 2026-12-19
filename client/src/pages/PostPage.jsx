import { Button, Spinner, Alert } from 'flowbite-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import CallToAction from '../components/CallToAction';
import CommentSection from '../components/CommentSection';
import PostCard from '../components/PostCard';
import RouteVisualizer from '../components/RouteVisualizer';
import TravelerStories from '../components/TravelerStories';
import LocalPartners from '../components/LocalPartners';
import TravelerInsights from '../components/TravelerInsights';
import TravelAlerts from '../components/TravelAlerts';
import { useSocket } from '../context/SocketContext';
import { Helmet } from 'react-helmet-async';
import { HiBookmark, HiOutlineBookmark, HiCheckCircle, HiOutlineExclamationCircle, HiArrowLeft } from 'react-icons/hi';
import { useSelector } from 'react-redux';
import DOMPurify from 'dompurify';
import PlaceRecommendations from '../components/PlaceRecommendations';
import { getCleanPostImage, handleImageFallback } from '../utils/imageHelper';

export default function PostPage() {
  const { postSlug } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [post, setPost] = useState(null);
  const [recentPosts, setRecentPosts] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [summarizing, setSummarizing] = useState(false);
  const [activeReaders, setActiveReaders] = useState(1);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const { currentUser } = useSelector((state) => state.user);
  const socket = useSocket();

  // Scroll Progress Listener
  useEffect(() => {
    const handleScroll = () => {
      const totalScroll = document.documentElement.scrollTop;
      const windowHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const scroll = `${totalScroll / windowHeight}`;
      setScrollProgress(scroll);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const fetchPost = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/post/getposts?slug=${postSlug}`);
        const data = await res.json();
        if (!res.ok) {
          setError(true);
          setLoading(false);
          return;
        }
        if (res.ok) {
          setPost(data.posts[0]);
          if (currentUser && data.posts[0]) {
            setIsSaved(currentUser.savedPosts?.includes(data.posts[0]._id));
          }
          setLoading(false);
          setError(false);
        }
      } catch (error) {
        setError(true);
        setLoading(false);
      }
    };
    fetchPost();
  }, [postSlug]);

  useEffect(() => {
    if (socket && post) {
      socket.emit('joinPost', post._id);
      
      socket.on('activeReadersUpdate', (count) => {
        setActiveReaders(count);
      });

      return () => {
        socket.emit('leavePost', post._id);
        socket.off('activeReadersUpdate');
      };
    }
  }, [socket, post]);

  useEffect(() => {
    try {
      const fetchRelatedPosts = async () => {
        if (!post) return;
        const res = await fetch(`/api/post/getposts?category=${post.category}&limit=3`);
        const data = await res.json();
        if (res.ok) {
          // Filter out the current post from recommendations
          setRecentPosts(data.posts.filter((p) => p._id !== post._id));
        }
      };
      fetchRelatedPosts();
    } catch (error) {
      console.log(error.message);
    }
  }, [post]);

  const handleSavePost = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/user/savePost/${post._id}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setIsSaved(!isSaved);
      }
    } catch (error) {
      console.log(error.message);
    }
  };

  if (loading)
    return (
      <div className='flex justify-center items-center min-h-screen'>
        <Spinner size='xl' />
      </div>
    );
  return (
    <>
      {post && (
        <Helmet>
          <title>{post.title} | Travel Diaries</title>
          <meta name="description" content={post.content.replace(/<[^>]+>/g, '').substring(0, 160)} />
          <meta property="og:title" content={post.title} />
          <meta property="og:description" content={post.content.replace(/<[^>]+>/g, '').substring(0, 160)} />
          <meta property="og:image" content={getCleanPostImage(post)} />
          <meta property="og:url" content={window.location.href} />
        </Helmet>
      )}
      {/* Reading Progress Bar */}
      <div 
        className='fixed top-0 left-0 h-1 bg-gradient-to-r from-teal-400 to-blue-500 z-50 transition-all duration-150' 
        style={{ width: `${scrollProgress * 100}%` }}
      />
      <main className='p-3 flex flex-col max-w-6xl mx-auto min-h-screen relative mt-4'>
        {post && (
          <>
            {/* Top Breadcrumbs & Back Button Bar */}
            <div className='w-full max-w-5xl mx-auto flex flex-col items-start gap-3 py-2 mb-2 sm:flex-row sm:items-center sm:justify-between'>
              <button
                onClick={() => {
                  if (window.history.length > 2) {
                    navigate(-1);
                  } else {
                    navigate('/destinations');
                  }
                }}
                className='inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-teal-600 dark:hover:text-teal-400 bg-white dark:bg-slate-800 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm transition-all hover:-translate-x-0.5'
                title='Go back to previous page'
              >
                <HiArrowLeft className='w-4 h-4' />
                <span>Back</span>
              </button>

              <div className='flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400'>
                <Link to='/' className='hover:text-teal-600 dark:hover:text-teal-400 transition-colors'>
                  Home
                </Link>
                <span>/</span>
                <Link to='/destinations' className='hover:text-teal-600 dark:hover:text-teal-400 transition-colors'>
                  Destinations
                </Link>
                <span>/</span>
                <span className='text-slate-800 dark:text-slate-200 font-medium truncate max-w-[130px] sm:max-w-[240px]'>
                  {post.title}
                </span>
              </div>
            </div>

            <div className='flex justify-center items-center mt-3 space-x-2 text-teal-500 font-semibold animate-pulse'>
              <span className='h-3 w-3 bg-teal-500 rounded-full inline-block'></span>
              <span>{activeReaders} people are reading this right now</span>
            </div>
            <h1 className='text-3xl mt-5 p-3 text-center font-serif max-w-2xl mx-auto lg:text-4xl'>
              {post.title}
            </h1>

            {/* Verification Status Badge / AI Warning Banner */}
            {post.isVerified ? (
              <div className='mx-auto max-w-2xl mt-2 flex items-center justify-center gap-2 text-xs px-4 py-2 rounded-full bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-medium shadow-sm'>
                <HiCheckCircle className='w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0' />
                <span>
                  <strong>Verified Guide:</strong> Authenticated by Travel Diaries editorial team • Last verified on {new Date(post.verifiedAt || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
            ) : post.source === 'ai' ? (
              <div className='mx-auto max-w-2xl mt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs px-4 py-2.5 rounded-2xl bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200 border border-amber-200 dark:border-amber-800 shadow-sm'>
                <div className='flex items-center gap-2 text-left'>
                  <HiOutlineExclamationCircle className='w-5 h-5 text-amber-600 flex-shrink-0' />
                  <span>AI-generated guide, not yet verified by travelers. Double-check timings, prices and permits locally.</span>
                </div>
                {currentUser?.isAdmin && (
                  <Button
                    size='xs'
                    color='success'
                    className='flex-shrink-0 font-bold whitespace-nowrap'
                    onClick={async () => {
                      try {
                        const res = await fetch(`/api/post/verifypost/${post._id}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ verified: true }),
                        });
                        const updated = await res.json();
                        if (res.ok) {
                          setPost(updated);
                        }
                      } catch (err) {
                        console.error('Failed to verify post:', err);
                      }
                    }}
                  >
                    ✓ Verify as Admin
                  </Button>
                )}
              </div>
            ) : null}
            <div className='flex justify-between items-center w-full max-w-2xl mx-auto'>
              <Link
                to={`/search?category=${post.category}`}
                className='self-center mt-5'
              >
                <Button color='gray' pill size='xs'>
                  {post.category}
                </Button>
              </Link>
              {currentUser && (
                <div className='mt-5 flex gap-4'>
                  <button 
                    onClick={handleSavePost}
                    className='flex items-center gap-2 text-slate-500 hover:text-teal-500 transition-colors'
                  >
                    {isSaved ? <HiBookmark className='w-6 h-6 text-teal-500' /> : <HiOutlineBookmark className='w-6 h-6' />}
                    <span className='text-sm font-medium'>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                  {post.userId && post.userId !== currentUser._id && (
                    <Link to={`/chat?userId=${post.userId}`}>
                      <Button size='xs' outline gradientDuoTone='purpleToBlue'>
                        Message Author
                      </Button>
                    </Link>
                  )}
                </div>
              )}
            </div>
            <img
              src={getCleanPostImage(post)}
              alt={post.title}
              loading='lazy'
              referrerPolicy='no-referrer'
              onError={(e) => handleImageFallback(e, post.category, post.slug, post.title)}
              className='mt-8 rounded-2xl max-h-[550px] w-full object-cover shadow-lg border border-slate-200 dark:border-slate-800'
            />
            <div className='flex justify-between p-3 border-b border-slate-300 dark:border-slate-700 mx-auto w-full max-w-4xl text-xs text-slate-500'>
              <span>Published: {new Date(post.createdAt || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <span className='italic'>
                {Math.max(2, Math.ceil((post.content?.length || 1000) / 400))} mins read
              </span>
            </div>

            {/* Top Place Recommendations with Photos (Prominently displayed at top) */}
            <div className='w-full max-w-5xl mx-auto'>
              <PlaceRecommendations post={post} />
            </div>

            <div className='max-w-2xl mx-auto w-full p-3 mt-4'>
              <Button 
                gradientDuoTone='purpleToPink' 
                outline 
                onClick={async () => {
                  try {
                    setSummarizing(true);
                    const res = await fetch('/api/ai/summarize', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ content: post.content.replace(/<[^>]+>/g, '') })
                    });
                    const data = await res.json();
                    if (res.ok) setAiSummary(data.summary);
                  } catch (err) {
                    console.log(err);
                  } finally {
                    setSummarizing(false);
                  }
                }}
                disabled={summarizing}
              >
                {summarizing ? <><Spinner size='sm' /> Generating 30-Sec Summary...</> : '✨ AI Quick Summary (30-Sec Read)'}
              </Button>
              {aiSummary && (
                <div className='mt-4 p-4 border border-teal-500 rounded-lg bg-teal-50 dark:bg-slate-800'>
                  <h3 className='font-bold text-teal-600 mb-2'>✨ AI Quick Highlights:</h3>
                  <p className='text-sm italic'>{aiSummary}</p>
                </div>
              )}
            </div>
            <div
              className='p-3 max-w-2xl mx-auto w-full post-content'
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(post.content) }}
            ></div>

            {/* AI Video Walkthrough (if uploaded) */}
            {post.videoUrl && (
              <div className='my-8 max-w-4xl mx-auto w-full p-4 bg-slate-900 text-white rounded-3xl shadow-2xl border border-slate-800 overflow-hidden'>
                <div className='flex items-center justify-between mb-3 px-2'>
                  <div className='flex items-center gap-2'>
                    <span className='px-3 py-1 bg-teal-500/20 text-teal-300 font-semibold text-xs rounded-full uppercase tracking-wider'>
                      🎬 AI Route Walkthrough
                    </span>
                    <h3 className='font-bold text-base sm:text-lg text-slate-100'>
                      Visual Guide: {post.title}
                    </h3>
                  </div>
                  <span className='text-xs text-slate-400'>Official Guide</span>
                </div>
                <video
                  controls
                  playsInline
                  poster={post.image}
                  className='w-full rounded-2xl max-h-[500px] bg-black shadow-inner'
                >
                  <source src={post.videoUrl} type='video/mp4' />
                  Your browser does not support the video tag.
                </video>
                <p className='text-xs text-slate-400 mt-2.5 px-2'>
                  Visual route walkthrough detailing transit options, easiest travel routes, and essential waypoints based on real reviews.
                </p>
              </div>
            )}

            {/* Interactive Route Journey & AI Audio Guide */}
            <div className='w-full max-w-5xl mx-auto'>
              <RouteVisualizer post={post} />
            </div>

            {/* Share Section */}
            <div className='max-w-2xl mx-auto w-full p-3 border-t border-slate-500 flex items-center justify-between mt-5'>
              <span className='font-semibold text-gray-500'>Share this diary:</span>
              <div className='flex gap-2'>
                <Button 
                  size='xs' 
                  gradientDuoTone='purpleToBlue' 
                  outline
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    alert('Link copied to clipboard!');
                  }}
                >
                  Copy Link
                </Button>
                <Button 
                  size='xs' 
                  color='success' 
                  outline
                  onClick={() => window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(`Check out this travel guide for ${post.title}: ${window.location.href}`)}`, '_blank')}
                >
                  WhatsApp
                </Button>
                <Button 
                  size='xs' 
                  color='blue' 
                  outline
                  onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Check out this travel diary: ${post.title}`)}&url=${encodeURIComponent(window.location.href)}`, '_blank', 'noopener')}
                >
                  Twitter / X
                </Button>
              </div>
            </div>
          </>
        )}
      </main>

      <div className='max-w-4xl mx-auto w-full'>
        {/* <CallToAction /> */}
      </div>
      {post && (
        <>
          <TravelAlerts placeSlug={post.slug} placeName={post.title.split(':')[0]} />

          <TravelerInsights placeSlug={post.slug} placeName={post.title.split(':')[0]} postId={post._id} />

          <LocalPartners placeSlug={post.slug} placeName={post.title.split(':')[0]} />

          <TravelerStories placeSlug={post.slug} placeName={post.title.split(':')[0]} />

          <CommentSection postId={post._id} />

          <div className='flex flex-col justify-center items-center mb-5'>
            <h1 className='text-xl mt-5 font-semibold text-teal-500'>Related Articles in {post.category}</h1>
            <div className='flex flex-wrap gap-5 mt-5 justify-center'>
              {recentPosts && recentPosts.length > 0 ? (
                recentPosts.map((post) => <PostCard key={post._id} post={post} />)
              ) : (
                <p className='text-gray-500'>No other articles in this category yet.</p>
              )}
            </div>
          </div>

          <div className='flex justify-center mt-6 mb-12'>
            <button
              onClick={() => {
                if (window.history.length > 2) {
                  navigate(-1);
                } else {
                  navigate('/destinations');
                }
              }}
              className='inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-teal-600 hover:text-white dark:hover:bg-teal-600 transition-all shadow-sm border border-slate-200 dark:border-slate-700'
            >
              <HiArrowLeft className='w-4 h-4' />
              <span>Back to Previous Page</span>
            </button>
          </div>
        </>
      )}
    </>
  );
}

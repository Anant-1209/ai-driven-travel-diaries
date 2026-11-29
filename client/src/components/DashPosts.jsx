import { Modal, Table, Button, Badge } from 'flowbite-react';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { HiOutlineExclamationCircle, HiCheckCircle, HiExclamation, HiBadgeCheck, HiFilter } from 'react-icons/hi';
import { getCleanPostImage, handleImageFallback } from '../utils/imageHelper';

export default function DashPosts() {
  const { currentUser } = useSelector((state) => state.user);
  const [userPosts, setUserPosts] = useState([]);
  const [showMore, setShowMore] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [postIdToDelete, setPostIdToDelete] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all', 'ai_pending', 'verified', 'my_posts'
  const [loadingVerify, setLoadingVerify] = useState(null);

  const fetchPosts = async (type = filterType) => {
    try {
      let url = '/api/post/getposts?limit=15';
      if (type === 'my_posts') {
        url += `&userId=${currentUser._id}`;
      } else if (type === 'ai_pending') {
        url += `&source=ai&isVerified=false`;
      } else if (type === 'verified') {
        url += `&isVerified=true`;
      }
      
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) {
        setUserPosts(data.posts || []);
        setShowMore((data.posts || []).length >= 15);
      }
    } catch (error) {
      console.log(error.message);
    }
  };

  useEffect(() => {
    if (currentUser?.isAdmin) {
      fetchPosts(filterType);
    }
  }, [currentUser?._id, filterType]);

  const handleShowMore = async () => {
    const startIndex = userPosts.length;
    try {
      let url = `/api/post/getposts?startIndex=${startIndex}&limit=15`;
      if (filterType === 'my_posts') {
        url += `&userId=${currentUser._id}`;
      } else if (filterType === 'ai_pending') {
        url += `&source=ai&isVerified=false`;
      } else if (filterType === 'verified') {
        url += `&isVerified=true`;
      }

      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) {
        setUserPosts((prev) => [...prev, ...(data.posts || [])]);
        if ((data.posts || []).length < 15) {
          setShowMore(false);
        }
      }
    } catch (error) {
      console.log(error.message);
    }
  };

  const handleDeletePost = async () => {
    setShowModal(false);
    try {
      const res = await fetch(
        `/api/post/deletepost/${postIdToDelete}/${currentUser._id}`,
        {
          method: 'DELETE',
        }
      );
      const data = await res.json();
      if (!res.ok) {
        console.log(data.message);
      } else {
        setUserPosts((prev) =>
          prev.filter((post) => post._id !== postIdToDelete)
        );
      }
    } catch (error) {
      console.log(error.message);
    }
  };

  const handleToggleVerify = async (post) => {
    const nextStatus = !post.isVerified;
    setLoadingVerify(post._id);
    try {
      const res = await fetch(`/api/post/verifypost/${post._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verified: nextStatus }),
      });
      const updated = await res.json();
      if (res.ok) {
        setUserPosts((prev) =>
          prev.map((p) =>
            p._id === post._id
              ? { ...p, isVerified: nextStatus, verifiedAt: nextStatus ? new Date().toISOString() : null }
              : p
          )
        );
      }
    } catch (error) {
      console.error('Failed to toggle verification:', error);
    } finally {
      setLoadingVerify(null);
    }
  };

  return (
    <div className='w-full max-w-7xl mx-auto p-4 md:p-6'>
      {/* Admin Header with Filters */}
      <div className='flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6'>
        <div>
          <h1 className='text-2xl font-extrabold text-slate-800 dark:text-white flex items-center gap-2'>
            <HiBadgeCheck className='w-7 h-7 text-teal-600' />
            Destination Management & Verification
          </h1>
          <p className='text-sm text-slate-500 mt-1'>
            Review AI-generated guides, inspect waypoints and photos, and mark places verified with date tags.
          </p>
        </div>

        {/* Filter Pills */}
        <div className='flex flex-wrap gap-2 items-center bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold'>
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              filterType === 'all'
                ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            All Destinations
          </button>
          <button
            onClick={() => setFilterType('ai_pending')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              filterType === 'ai_pending'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-amber-600 dark:text-amber-400 hover:text-amber-700'
            }`}
          >
            <HiExclamation className='w-3.5 h-3.5' />
            AI Pending Review
          </button>
          <button
            onClick={() => setFilterType('verified')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              filterType === 'verified'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-teal-600 dark:text-teal-400 hover:text-teal-700'
            }`}
          >
            <HiCheckCircle className='w-3.5 h-3.5' />
            Verified Guides
          </button>
          <button
            onClick={() => setFilterType('my_posts')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              filterType === 'my_posts'
                ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            My Posts
          </button>
        </div>
      </div>

      {/* Posts Table */}
      {currentUser.isAdmin && userPosts.length > 0 ? (
        <div className='overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm'>
          <Table hoverable>
            <Table.Head className='bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300'>
              <Table.HeadCell>Destination Image</Table.HeadCell>
              <Table.HeadCell>Destination Title</Table.HeadCell>
              <Table.HeadCell>Category</Table.HeadCell>
              <Table.HeadCell>Source / Status</Table.HeadCell>
              <Table.HeadCell>Verification Action</Table.HeadCell>
              <Table.HeadCell>Edit</Table.HeadCell>
              <Table.HeadCell>Delete</Table.HeadCell>
            </Table.Head>
            <Table.Body className='divide-y divide-slate-100 dark:divide-slate-800 text-xs'>
              {userPosts.map((post) => {
                const formattedDate = post.verifiedAt
                  ? new Date(post.verifiedAt).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '29 Nov 2026';

                return (
                  <Table.Row key={post._id} className='bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'>
                    <Table.Cell className='w-28'>
                      <Link to={`/post/${post.slug}`} className='block overflow-hidden rounded-lg'>
                        <img
                          src={getCleanPostImage(post)}
                          alt={post.title}
                          loading='lazy'
                          referrerPolicy='no-referrer'
                          onError={(e) => handleImageFallback(e, post.category, post.slug, post.title)}
                          className='w-24 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700'
                        />
                      </Link>
                    </Table.Cell>

                    <Table.Cell className='font-semibold text-slate-900 dark:text-white max-w-xs'>
                      <Link
                        className='hover:text-teal-600 dark:hover:text-teal-400 line-clamp-2'
                        to={`/post/${post.slug}`}
                      >
                        {post.title}
                      </Link>
                      <span className='text-[11px] text-slate-400 font-normal block mt-0.5'>
                        /post/{post.slug}
                      </span>
                    </Table.Cell>

                    <Table.Cell>
                      <span className='px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase'>
                        {post.category}
                      </span>
                    </Table.Cell>

                    {/* Source / Verification Badge */}
                    <Table.Cell>
                      {post.isVerified ? (
                        <div className='flex flex-col gap-0.5'>
                          <span className='inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 rounded-full font-bold text-[11px] w-fit'>
                            <HiCheckCircle className='w-3.5 h-3.5' />
                            Verified Guide
                          </span>
                          <span className='text-[10px] text-slate-400'>
                            Verified on {formattedDate}
                          </span>
                        </div>
                      ) : post.source === 'ai' ? (
                        <div className='flex flex-col gap-0.5'>
                          <span className='inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 rounded-full font-bold text-[11px] w-fit'>
                            <HiExclamation className='w-3.5 h-3.5' />
                            AI Pending Review
                          </span>
                          <span className='text-[10px] text-amber-600 dark:text-amber-400 font-medium'>
                            Needs admin verification
                          </span>
                        </div>
                      ) : (
                        <span className='inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 rounded-full font-bold text-[11px] w-fit'>
                          Curated Content
                        </span>
                      )}
                    </Table.Cell>

                    {/* Verification Toggle Action */}
                    <Table.Cell>
                      <Button
                        size='xs'
                        color={post.isVerified ? 'gray' : 'success'}
                        disabled={loadingVerify === post._id}
                        onClick={() => handleToggleVerify(post)}
                        className='font-bold shadow-sm'
                      >
                        {loadingVerify === post._id ? (
                          'Updating...'
                        ) : post.isVerified ? (
                          'Revoke Verification'
                        ) : (
                          '✓ Mark Verified'
                        )}
                      </Button>
                    </Table.Cell>

                    <Table.Cell>
                      <Link
                        className='font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400 hover:underline'
                        to={`/update-post/${post._id}`}
                      >
                        Edit
                      </Link>
                    </Table.Cell>

                    <Table.Cell>
                      <span
                        onClick={() => {
                          setShowModal(true);
                          setPostIdToDelete(post._id);
                        }}
                        className='font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer'
                      >
                        Delete
                      </span>
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table>

          {showMore && (
            <button
              onClick={handleShowMore}
              className='w-full text-teal-600 dark:text-teal-400 font-semibold text-sm py-4 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors'
            >
              Load More Destinations ↓
            </button>
          )}
        </div>
      ) : (
        <div className='p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800'>
          <p className='text-slate-500 text-sm'>No destinations found matching this filter.</p>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        show={showModal}
        onClose={() => setShowModal(false)}
        popup
        size='md'
      >
        <Modal.Header />
        <Modal.Body>
          <div className='text-center'>
            <HiOutlineExclamationCircle className='h-14 w-14 text-red-500 dark:text-red-400 mb-4 mx-auto' />
            <h3 className='mb-5 text-lg font-normal text-slate-700 dark:text-slate-300'>
              Are you sure you want to delete this destination guide?
            </h3>
            <div className='flex justify-center gap-4'>
              <Button color='failure' onClick={handleDeletePost}>
                Yes, I'm sure
              </Button>
              <Button color='gray' onClick={() => setShowModal(false)}>
                No, cancel
              </Button>
            </div>
          </div>
        </Modal.Body>
      </Modal>
    </div>
  );
}

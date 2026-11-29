import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Button, Spinner, Alert } from 'flowbite-react';
import { HiCheckCircle, HiMail } from 'react-icons/hi';

export default function Unsubscribe() {
  const [searchParams] = useSearchParams();
  const emailFromUrl = searchParams.get('email') || '';
  const [email, setEmail] = useState(emailFromUrl);
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [message, setMessage] = useState('');

  const handleUnsubscribe = async (targetEmail) => {
    const toUnsub = (targetEmail || email).trim();
    if (!toUnsub) return;

    setStatus('loading');
    try {
      const res = await fetch('/api/newsletter/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: toUnsub }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatus('success');
        setMessage(data.message || 'You have been successfully unsubscribed.');
      } else {
        setStatus('error');
        setMessage(data.message || 'Failed to unsubscribe. Please try again.');
      }
    } catch {
      setStatus('error');
      setMessage('Network error. Please try again later.');
    }
  };

  useEffect(() => {
    if (emailFromUrl) {
      handleUnsubscribe(emailFromUrl);
    }
  }, [emailFromUrl]);

  return (
    <div className='min-h-[70vh] flex items-center justify-center px-4 py-16 bg-slate-50 dark:bg-slate-900'>
      <div className='max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-200 dark:border-slate-700 shadow-xl text-center'>
        <div className='w-16 h-16 mx-auto mb-5 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center text-3xl shadow-sm'>
          {status === 'success' ? <HiCheckCircle className='w-10 h-10' /> : <HiMail className='w-8 h-8' />}
        </div>

        <h1 className='text-2xl font-extrabold text-slate-900 dark:text-white mb-2'>
          {status === 'success' ? 'Unsubscribed Successfully' : 'Newsletter Unsubscribe'}
        </h1>

        {status === 'loading' && (
          <div className='py-6 flex flex-col items-center gap-3'>
            <Spinner size='lg' color='teal' />
            <p className='text-xs text-slate-500'>Updating your subscription preferences...</p>
          </div>
        )}

        {status === 'success' && (
          <div className='space-y-5 my-4'>
            <Alert color='success' className='text-xs font-medium'>
              {email ? (
                <>Your email <strong>{email}</strong> has been removed from our newsletter list.</>
              ) : (
                message
              )}
            </Alert>
            <p className='text-xs text-slate-500 dark:text-slate-400 leading-relaxed'>
              You will no longer receive periodic travel stories and updates from Travel Diaries. If you ever change your mind, you can re-subscribe on our homepage anytime.
            </p>
            <Link to='/' className='inline-block w-full'>
              <Button gradientDuoTone='tealToLime' className='w-full font-bold'>
                Return to Home
              </Button>
            </Link>
          </div>
        )}

        {status !== 'loading' && status !== 'success' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUnsubscribe();
            }}
            className='space-y-4 mt-4 text-left'
          >
            <p className='text-xs text-slate-600 dark:text-slate-400 text-center mb-4'>
              Enter your email address below to confirm unsubscription from all Travel Diaries newsletter broadcasts.
            </p>
            <div>
              <input
                type='email'
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder='your.email@example.com'
                className='w-full px-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500'
              />
            </div>
            {status === 'error' && (
              <Alert color='failure' className='text-xs'>
                {message}
              </Alert>
            )}
            <Button
              type='submit'
              color='failure'
              className='w-full font-bold'
            >
              Confirm Unsubscribe
            </Button>
            <div className='text-center pt-2'>
              <Link to='/' className='text-xs text-slate-500 hover:text-teal-600 underline'>
                Cancel and return home
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

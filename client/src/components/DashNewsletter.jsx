import { useState, useEffect } from 'react';
import { Button, TextInput, Textarea, Alert, Table, Spinner, Modal } from 'flowbite-react';
import { HiMail, HiPaperAirplane, HiUserGroup, HiCheckCircle } from 'react-icons/hi';

export default function DashNewsletter() {
  const [subscribers, setSubscribers] = useState([]);
  const [totalSubscribers, setTotalSubscribers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [statusType, setStatusType] = useState('success');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [composerMode, setComposerMode] = useState('broadcast'); // 'broadcast' | 'individual'
  const [individualEmail, setIndividualEmail] = useState('');
  const [individualSubject, setIndividualSubject] = useState('');
  const [individualContent, setIndividualContent] = useState('');
  const [sendingIndividual, setSendingIndividual] = useState(false);

  useEffect(() => {
    const fetchSubscribers = async () => {
      try {
        setLoading(true);
        const res = await fetch('/api/newsletter');
        if (res.ok) {
          const data = await res.json();
          setSubscribers(data.latest || []);
          setTotalSubscribers(data.total || 0);
        }
      } catch (err) {
        console.error('Failed to load subscribers:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchSubscribers();
  }, []);

  const handleSendNewsletter = async () => {
    setShowConfirmModal(false);
    if (!subject.trim() || !content.trim()) {
      setStatusMessage('Please fill in both the subject and the content.');
      setStatusType('failure');
      return;
    }

    try {
      setSending(true);
      setStatusMessage(null);
      const res = await fetch('/api/newsletter/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, content }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage(data.message || 'Newsletter successfully sent!');
        setStatusType('success');
        setSubject('');
        setContent('');
      } else {
        setStatusMessage(data.message || 'Failed to send newsletter.');
        setStatusType('failure');
      }
    } catch (err) {
      setStatusMessage(err.message || 'Error broadcasting newsletter.');
      setStatusType('failure');
    } finally {
      setSending(false);
    }
  };

  const handleSendIndividual = async (e) => {
    e.preventDefault();
    if (!individualEmail.trim() || !individualSubject.trim() || !individualContent.trim()) {
      setStatusMessage('Please fill in recipient email, subject, and content.');
      setStatusType('failure');
      return;
    }

    try {
      setSendingIndividual(true);
      setStatusMessage(null);
      const res = await fetch('/api/newsletter/send-individual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: individualEmail.trim(),
          subject: individualSubject.trim(),
          content: individualContent.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage(data.message || `Official email successfully sent to ${individualEmail}!`);
        setStatusType('success');
        setIndividualEmail('');
        setIndividualSubject('');
        setIndividualContent('');
      } else {
        setStatusMessage(data.message || 'Failed to send individual email.');
        setStatusType('failure');
      }
    } catch (err) {
      setStatusMessage(err.message || 'Error dispatching individual email.');
      setStatusType('failure');
    } finally {
      setSendingIndividual(false);
    }
  };

  return (
    <div className='p-4 md:p-8 w-full max-w-5xl mx-auto'>
      <div className='flex items-center gap-3 mb-6'>
        <div className='p-3 bg-teal-100 dark:bg-teal-900/40 rounded-xl text-teal-600 dark:text-teal-400'>
          <HiMail className='w-6 h-6' />
        </div>
        <div>
          <h1 className='text-2xl font-bold text-slate-800 dark:text-white'>Newsletter & Subscribers</h1>
          <p className='text-sm text-slate-500 dark:text-slate-400'>Broadcast travel updates, stories, and news directly to your audience.</p>
        </div>
      </div>

      {statusMessage && (
        <Alert color={statusType} className='mb-6' onDismiss={() => setStatusMessage(null)}>
          {statusMessage}
        </Alert>
      )}

      {/* Stats Cards */}
      <div className='grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8'>
        <div className='p-5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between'>
          <div>
            <p className='text-xs font-semibold text-slate-500 uppercase tracking-wider'>Active Subscribers</p>
            <h3 className='text-3xl font-extrabold text-teal-600 dark:text-teal-400 mt-1'>
              {loading ? <Spinner size='sm' /> : totalSubscribers}
            </h3>
          </div>
          <div className='p-3 bg-teal-50 dark:bg-teal-950/50 rounded-lg text-teal-600'>
            <HiUserGroup className='w-7 h-7' />
          </div>
        </div>

        <div className='p-5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between'>
          <div>
            <p className='text-xs font-semibold text-slate-500 uppercase tracking-wider'>Broadcast Status</p>
            <h3 className='text-base font-semibold text-slate-700 dark:text-slate-300 mt-2 flex items-center gap-2'>
              <HiCheckCircle className='w-5 h-5 text-emerald-500' /> Resend & Local Ready
            </h3>
          </div>
          <div className='p-3 bg-blue-50 dark:bg-blue-950/50 rounded-lg text-blue-600'>
            <HiPaperAirplane className='w-7 h-7' />
          </div>
        </div>
      </div>

      {/* Composer Section with Mode Toggle */}
      <div className='bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm mb-8'>
        <div className='flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-100 dark:border-slate-700'>
          <h2 className='text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2'>
            <HiPaperAirplane className='w-5 h-5 text-teal-600 rotate-45' />
            {composerMode === 'broadcast' ? 'Broadcast Newsletter' : 'Send Official Direct Email'}
          </h2>

          <div className='flex gap-2 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl'>
            <button
              onClick={() => setComposerMode('broadcast')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                composerMode === 'broadcast'
                  ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              📢 Broadcast to All ({totalSubscribers})
            </button>
            <button
              onClick={() => setComposerMode('individual')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                composerMode === 'individual'
                  ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              ✉️ Direct Official Email
            </button>
          </div>
        </div>

        {composerMode === 'broadcast' ? (
          <div className='space-y-4'>
            <div>
              <label className='block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5'>
                Subject Line
              </label>
              <TextInput
                placeholder='e.g. 5 Hidden Winter Spots in Himachal 🏔️'
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
              />
            </div>

            <div>
              <label className='block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5'>
                Message Body
              </label>
              <Textarea
                rows={6}
                placeholder='Hello travelers! Today we explore...'
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
              />
            </div>

            <div className='flex justify-end pt-2'>
              <Button
                gradientDuoTone='tealToLime'
                onClick={() => setShowConfirmModal(true)}
                disabled={sending || !subject.trim() || !content.trim() || totalSubscribers === 0}
              >
                {sending ? <Spinner size='sm' className='mr-2' /> : <HiPaperAirplane className='w-4 h-4 mr-2 rotate-45' />}
                Send to All {totalSubscribers} Subscribers
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSendIndividual} className='space-y-4'>
            <div>
              <label className='block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5'>
                Recipient Email
              </label>
              <TextInput
                type='email'
                placeholder='partner@agency.com or traveler@example.com'
                value={individualEmail}
                onChange={(e) => setIndividualEmail(e.target.value)}
                required
              />
              <span className='text-[11px] text-slate-500 mt-1 block'>
                This will be dispatched from <strong>contact@traveldiaries.live</strong> so your personal Gmail remains private.
              </span>
            </div>

            <div>
              <label className='block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5'>
                Subject Line
              </label>
              <TextInput
                placeholder='Re: Collaboration Proposal / Inquiry'
                value={individualSubject}
                onChange={(e) => setIndividualSubject(e.target.value)}
                required
              />
            </div>

            <div>
              <label className='block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5'>
                Message Content
              </label>
              <Textarea
                rows={6}
                placeholder='Hi [Name], thank you for reaching out to Travel Diaries...'
                value={individualContent}
                onChange={(e) => setIndividualContent(e.target.value)}
                required
              />
            </div>

            <div className='flex justify-end pt-2'>
              <Button
                type='submit'
                gradientDuoTone='purpleToBlue'
                disabled={sendingIndividual || !individualEmail.trim() || !individualSubject.trim() || !individualContent.trim()}
              >
                {sendingIndividual ? <Spinner size='sm' className='mr-2' /> : <HiPaperAirplane className='w-4 h-4 mr-2 rotate-45' />}
                Send Official Email
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Subscriber List Table */}
      <div className='bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden'>
        <div className='p-4 border-b border-slate-200 dark:border-slate-700'>
          <h2 className='text-base font-bold text-slate-800 dark:text-white'>Recent Subscribers</h2>
        </div>
        {loading ? (
          <div className='p-8 flex justify-center'>
            <Spinner size='lg' />
          </div>
        ) : subscribers.length > 0 ? (
          <Table hoverable>
            <Table.Head>
              <Table.HeadCell>Subscriber</Table.HeadCell>
              <Table.HeadCell>Subscribed Date</Table.HeadCell>
              <Table.HeadCell>Source</Table.HeadCell>
            </Table.Head>
            <Table.Body className='divide-y'>
              {subscribers.map((sub, idx) => (
                <Table.Row key={idx} className='bg-white dark:border-gray-700 dark:bg-gray-800'>
                  <Table.Cell className='font-medium text-slate-900 dark:text-white'>
                    {sub.name ? (
                      <div>
                        <span>{sub.name}</span>
                        <span className='block text-xs text-slate-500 font-normal'>{sub.email}</span>
                      </div>
                    ) : (
                      sub.email
                    )}
                  </Table.Cell>
                  <Table.Cell>{new Date(sub.createdAt).toLocaleDateString()}</Table.Cell>
                  <Table.Cell className='capitalize'>{sub.source || 'Website'}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        ) : (
          <div className='p-8 text-center text-slate-500 text-sm'>
            No subscribers yet. When visitors sign up from the website footer, they will appear here!
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      <Modal show={showConfirmModal} size='md' onClose={() => setShowConfirmModal(false)} popup>
        <Modal.Header />
        <Modal.Body>
          <div className='text-center'>
            <HiPaperAirplane className='mx-auto mb-4 h-14 w-14 text-teal-600 rotate-45' />
            <h3 className='mb-5 text-lg font-normal text-slate-700 dark:text-slate-300'>
              Are you sure you want to broadcast this newsletter to all <strong>{totalSubscribers}</strong> active subscribers?
            </h3>
            <div className='flex justify-center gap-4'>
              <Button gradientDuoTone='tealToLime' onClick={handleSendNewsletter}>
                Yes, Send Broadcast
              </Button>
              <Button color='gray' onClick={() => setShowConfirmModal(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </Modal.Body>
      </Modal>
    </div>
  );
}

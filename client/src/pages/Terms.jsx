import { Link } from 'react-router-dom';
import { CONTACT_EMAIL, LEGAL_UPDATED, SITE_NAME } from '../utils/site';

const sections = [
  {
    title: 'Using the site',
    items: [
      'You must be 18 or older, or use the site with permission from a parent or guardian.',
      'Keep your password safe. You are responsible for activity on your account.',
      'Do not post anything illegal, abusive, hateful, misleading, spam, or content you do not have the right to share.',
      'Do not try to break, overload, scrape or bypass the security of the site.',
    ],
  },
  {
    title: 'Your content',
    items: [
      'You keep ownership of the photos, videos and text you post.',
      `You allow ${SITE_NAME} to store and show that content on the site and in share previews so the features work.`,
      'We may remove content or suspend accounts that break these terms. Report problems to us by email.',
    ],
  },
  {
    title: 'AI trip plans, prices and alerts',
    items: [
      'AI-generated itineraries, fair-price figures and traveler alerts are guidance only. They can be wrong or out of date.',
      'Always confirm timings, prices, permits, weather and road conditions with official sources before you travel.',
      `${SITE_NAME} is not a travel agent and is not responsible for bookings, payments or services provided by third parties, including listed local partners.`,
    ],
  },
  {
    title: 'Liability',
    items: [
      'The site is provided "as is". To the extent the law allows, we are not liable for indirect losses arising from its use.',
      'These terms are governed by the laws of India.',
    ],
  },
];

export default function Terms() {
  return (
    <div className='max-w-3xl mx-auto px-4 py-12 min-h-screen text-slate-700 dark:text-slate-300'>
      <h1 className='text-3xl font-extrabold text-slate-900 dark:text-white mb-2'>Terms of Service</h1>
      <p className='text-sm text-slate-500 mb-8'>Last updated: {LEGAL_UPDATED}</p>
      <p className='mb-8'>
        By using {SITE_NAME} you agree to these terms and our{' '}
        <Link className='text-teal-600 underline' to='/privacy'>
          Privacy Policy
        </Link>
        .
      </p>
      {sections.map((s) => (
        <section key={s.title} className='mb-8'>
          <h2 className='text-xl font-bold text-slate-900 dark:text-white mb-3'>{s.title}</h2>
          <ul className='list-disc pl-6 space-y-2'>
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <p>
        Questions:{' '}
        <a className='text-teal-600 underline' href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
      </p>
    </div>
  );
}

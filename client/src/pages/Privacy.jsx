import { CONTACT_EMAIL, GRIEVANCE_OFFICER, LEGAL_UPDATED, SITE_NAME } from '../utils/site';

const sections = [
  {
    title: 'What we collect',
    items: [
      'Account details: username, email address, profile photo and a securely hashed password (or your Google account name, email and photo if you use "Continue with Google").',
      'Content you add: trips, stories, photos, videos, comments, ratings, price reports, travel alerts and direct messages.',
      'Newsletter: your email address, if you subscribe.',
      'Technical data: IP address, browser type and request logs, kept for security, abuse prevention and fixing errors.',
    ],
  },
  {
    title: 'How we use it',
    items: [
      'To run your account and show the content you choose to share.',
      'To build AI trip plans. The text of your request is sent to our AI providers (Google Gemini, Groq and xAI). Do not include personal details you do not want processed.',
      'To keep the community safe: rate limits, spam checks and automatic checks of comments for abusive language.',
      'To send the newsletter, only if you subscribed.',
    ],
  },
  {
    title: 'Cookies and local storage',
    items: [
      'One sign-in cookie (access_token). It is HTTP-only and secure, and is required for you to stay signed in.',
      'Your browser stores your theme and basic profile locally so pages load faster.',
      'We do not use advertising cookies and we do not sell your data.',
    ],
  },
  {
    title: 'Who we share it with',
    items: [
      'Service providers that host and run the site for us: Render (hosting), Cloudinary (photo and video storage), MongoDB Atlas (database), Google Firebase (Google sign-in), Grafana Cloud (error and request logs) and the AI providers listed above.',
      'Other users see what you publish (stories, comments, shared trips, your username and photo). Direct messages are visible only to you and the recipient.',
      'Authorities, when required by Indian law.',
    ],
  },
  {
    title: 'How long we keep it',
    items: [
      'Your data is kept while your account is active.',
      'When you delete your account (Dashboard > Profile > Delete account) we delete your account, trips, stories, comments, messages and conversations. Uploaded photo and video files are not yet removed automatically; email us and we will delete them.',
      'Security logs are kept for up to 30 days.',
    ],
  },
  {
    title: 'Your rights',
    items: [
      'Under the Digital Personal Data Protection Act, 2023 you can ask to access, correct or erase your personal data, withdraw consent, and raise a complaint.',
      `Email ${CONTACT_EMAIL} and we will respond within 30 days.`,
      'You must be 18 or older to create an account, or have permission from a parent or guardian.',
    ],
  },
];

export default function Privacy() {
  return (
    <div className='max-w-3xl mx-auto px-4 py-12 min-h-screen text-slate-700 dark:text-slate-300'>
      <h1 className='text-3xl font-extrabold text-slate-900 dark:text-white mb-2'>Privacy Policy</h1>
      <p className='text-sm text-slate-500 mb-8'>Last updated: {LEGAL_UPDATED}</p>
      <p className='mb-8'>
        This policy explains what personal data {SITE_NAME} collects, why, and the choices you have.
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
      <section className='mb-8'>
        <h2 className='text-xl font-bold text-slate-900 dark:text-white mb-3'>Grievance Officer</h2>
        <p>
          {GRIEVANCE_OFFICER} &middot;{' '}
          <a className='text-teal-600 underline' href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
        </p>
      </section>
    </div>
  );
}

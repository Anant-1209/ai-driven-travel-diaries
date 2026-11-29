import { Link } from 'react-router-dom';
import { CONTACT_EMAIL } from '../utils/site';

export default function FooterCom() {
  const currentYear = new Date().getFullYear();

  const footerSections = [
    {
      title: 'Destinations',
      links: [
        { name: 'Rajasthan (Jaipur)', href: '/post/jaipur' },
        { name: 'Kerala (Munnar)', href: '/post/munnar' },
        { name: 'Himachal (Shimla)', href: '/post/shimla' },
        { name: 'Goa (Beaches)', href: '/post/goa' },
        { name: 'Explore All Destinations', href: '/destinations' },
      ],
    },
    {
      title: 'Travel Tools & Resources',
      links: [
        { name: 'AI Trip Planner', href: '/ai-planner' },
        { name: 'Plan a Video Reel', href: '/plan-reel' },
        { name: 'Community Travel Stories', href: '/community' },
        { name: 'Search Travel Diaries', href: '/search' },
      ],
    },
    {
      title: 'Company',
      links: [
        { name: 'About Us', href: '/about' },
        { name: 'Community', href: '/community' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { name: 'Privacy Policy', href: '/privacy' },
        { name: 'Terms of Service', href: '/terms' },
      ],
    },
  ];

  return (
    <footer className='print:hidden bg-slate-900 text-slate-400'>
      {/* Main Footer */}
      <div className='max-w-7xl mx-auto px-4 py-16'>
        <div className='grid grid-cols-2 md:grid-cols-5 gap-8'>
          {/* Brand Column */}
          <div className='col-span-2 md:col-span-1'>
            <Link to='/' className='inline-block mb-4'>
              <span className='text-2xl font-extrabold text-white tracking-tight'>
                Travel<span className='text-teal-500'>Diaries</span>
              </span>
            </Link>
            <p className='text-sm leading-relaxed mb-6'>
              Your Honest India Travel Guide. AI-powered itineraries, fair local prices, verified stays, and real stories from explorers across India.
            </p>
            <a href={`mailto:${CONTACT_EMAIL}`} className='text-sm text-teal-400 hover:text-teal-300'>
              {CONTACT_EMAIL}
            </a>
          </div>

          {/* Link Columns */}
          {footerSections.map((section) => (
            <div key={section.title}>
              <h4 className='text-xs font-bold tracking-widest uppercase text-slate-300 mb-4'>
                {section.title}
              </h4>
              <ul className='space-y-2.5'>
                {section.links.map((link) => (
                  <li key={link.name}>
                    <Link
                      to={link.href}
                      className='text-sm text-slate-500 hover:text-teal-400 transition-colors'
                    >
                      {link.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Bar */}
      <div className='border-t border-slate-800'>
        <div className='max-w-7xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4'>
          <div className='text-xs text-slate-600 text-center sm:text-left'>
            <p>
              © {currentYear} Travel Diaries™ — Beyond Horizons. All rights reserved.
            </p>
            <p className='mt-1'>
              No part of this site may be reproduced without written permission.
            </p>
          </div>
          <div className='flex items-center gap-4 text-xs text-slate-600'>
            <Link to='/privacy' className='hover:text-slate-400 transition-colors'>Privacy</Link>
            <span>·</span>
            <Link to='/terms' className='hover:text-slate-400 transition-colors'>Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

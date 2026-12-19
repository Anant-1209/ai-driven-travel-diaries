/* eslint-disable react/prop-types */
import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const getText = (children) =>
  React.Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child);
      if (React.isValidElement(child)) return getText(child.props.children);
      return '';
    })
    .join('');

const hasNestedList = (children) =>
  React.Children.toArray(children).some(
    (child) => React.isValidElement(child) && (child.type === 'ul' || child.type === 'ol')
  );

const components = {
  h1: ({ children }) => (
    <h1 className='mb-4 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-3xl'>
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className='mb-4 mt-8 border-b border-slate-200 pb-2 text-xl font-bold text-slate-900 first:mt-0 dark:border-slate-700 dark:text-white'>
      {children}
    </h2>
  ),
  h3: ({ children }) => {
    const heading = getText(children).trim();
    const match = heading.match(/^day\s*(\d+)\s*:?\s*(.*)$/i);
    if (!match) {
      return <h3 className='mb-3 mt-7 text-lg font-bold text-slate-900 dark:text-white'>{children}</h3>;
    }

    return (
      <h3 className='mb-4 mt-8 flex items-center gap-3 border-b border-teal-100 pb-4 first:mt-0 dark:border-teal-900/70'>
        <span className='flex h-11 min-w-11 items-center justify-center rounded-xl bg-teal-700 px-2 text-sm font-extrabold text-white shadow-sm dark:bg-teal-600'>
          {String(Number(match[1])).padStart(2, '0')}
        </span>
        <span className='min-w-0'>
          <span className='block text-[0.68rem] font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300'>
            Day {match[1]}
          </span>
          {match[2] && (
            <span className='mt-0.5 block text-lg font-bold leading-snug text-slate-900 dark:text-white'>
              {match[2]}
            </span>
          )}
        </span>
      </h3>
    );
  },
  p: ({ children }) => {
    const text = getText(children).trim();
    if (/^note:\s*no continuous driving route is available/i.test(text)) return null;
    if (/^note\s*:/i.test(text)) {
      return (
        <p className='my-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100'>
          {children}
        </p>
      );
    }
    return <p className='my-3 leading-7 text-slate-700 dark:text-slate-300'>{children}</p>;
  },
  ul: ({ children }) => <ul className='my-3 space-y-3 pl-0'>{children}</ul>,
  ol: ({ children }) => <ol className='my-3 list-decimal space-y-3 pl-6 marker:font-bold marker:text-teal-700 dark:marker:text-teal-300'>{children}</ol>,
  li: ({ children }) => (
    <li
      className={
        hasNestedList(children)
          ? 'list-none rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-4'
          : 'ml-1 list-disc border-l-2 border-teal-200 py-1 pl-3 leading-6 text-slate-700 marker:text-teal-600 dark:border-teal-900 dark:text-slate-300 dark:marker:text-teal-300'
      }
    >
      {children}
    </li>
  ),
  strong: ({ children }) => {
    const label = getText(children).trim();
    if (/^(morning|afternoon|evening|night)\s*:?$/i.test(label)) {
      return (
        <span className='mb-2 inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-teal-800 dark:bg-teal-950/60 dark:text-teal-200'>
          {label.replace(/:$/, '')}
        </span>
      );
    }
    return <strong className='font-bold text-slate-900 dark:text-white'>{children}</strong>;
  },
  blockquote: ({ children }) => (
    <blockquote className='my-4 border-l-4 border-teal-500 bg-teal-50/70 px-4 py-2 text-slate-700 dark:bg-teal-950/30 dark:text-slate-300'>
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className='my-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700'>
      <table className='w-full min-w-[32rem] border-collapse text-sm'>{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className='bg-slate-100 dark:bg-slate-800'>{children}</thead>,
  th: ({ children }) => (
    <th className='border-b border-slate-200 px-4 py-3 text-left font-bold text-slate-800 dark:border-slate-700 dark:text-slate-100'>
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className='border-t border-slate-100 px-4 py-3 align-top text-slate-700 dark:border-slate-800 dark:text-slate-300'>
      {children}
    </td>
  ),
  hr: () => <hr className='my-6 border-slate-200 dark:border-slate-700' />,
};

export default function ItineraryContent({ children }) {
  return (
    <div className='itinerary-content'>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {typeof children === 'string' ? children.replace(/\r\n/g, '\n') : children}
      </ReactMarkdown>
    </div>
  );
}

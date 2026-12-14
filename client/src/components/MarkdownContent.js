import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const tableComponents = {
  table: ({ children }) =>
    React.createElement(
      'div',
      { className: 'my-4 overflow-x-auto rounded-lg' },
      React.createElement('table', { className: 'w-full min-w-[32rem] border-collapse text-sm' }, children)
    ),
  thead: ({ children }) => React.createElement('thead', { className: 'bg-slate-100 dark:bg-slate-700' }, children),
  th: ({ children }) =>
    React.createElement('th', { className: 'border border-slate-300 px-3 py-2 text-left font-semibold dark:border-slate-600' }, children),
  td: ({ children }) =>
    React.createElement('td', { className: 'border border-slate-200 px-3 py-2 align-top dark:border-slate-700' }, children),
};

const normalizeCompactTables = (markdown) =>
  markdown.replace(/^\s*\|.*\|\|.*$/gm, (row) => row.replace(/\|\|/g, '|\n|'));

export default function MarkdownContent({ children }) {
  return React.createElement(
    ReactMarkdown,
    { remarkPlugins: [remarkGfm], components: tableComponents },
    typeof children === 'string' ? normalizeCompactTables(children) : children
  );
}

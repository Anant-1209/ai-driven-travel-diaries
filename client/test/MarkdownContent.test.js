import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MarkdownContent from '../src/components/MarkdownContent.js';

test('markdown content renders itinerary budget tables as readable HTML tables', () => {
  const markdown = `## Estimated Budget

| Expense Category | Cost in INR |
| :--- | :--- |
| Stay | ₹800 – ₹1,200 (estimate) |
| Food | ₹600 – ₹900 (estimate) |
| Total per person | ₹2,600 – ₹3,900 |`;

  const html = renderToStaticMarkup(React.createElement(MarkdownContent, null, markdown));

  assert.match(html, /<table/);
  assert.match(html, /<th[^>]*>Expense Category<\/th>/);
  assert.match(html, /<td[^>]*>Stay<\/td>/);
  assert.match(html, /₹2,600 – ₹3,900/);
});

test('markdown content separates compact budget table rows from AI output', () => {
  const markdown = `## Estimated Budget

| Expense Category | Cost in INR || :--- | :--- || **Stay** (Shared hostel) | ₹800 – ₹1,200 (estimate) || **Food** (Local meals) | ₹600 – ₹900 (estimate) || **Total per person** | ₹2,600 – ₹3,900 |`;

  const html = renderToStaticMarkup(React.createElement(MarkdownContent, null, markdown));

  assert.match(html, /<table/);
  assert.match(html, /<td[^>]*><strong>Stay<\/strong> \(Shared hostel\)<\/td>/);
  assert.match(html, /<td[^>]*><strong>Total per person<\/strong><\/td>/);
  assert.match(html, /₹2,600 – ₹3,900/);
});

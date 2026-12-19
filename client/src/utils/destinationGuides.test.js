import test from 'node:test';
import assert from 'node:assert/strict';
import { deduplicateDestinationGuides } from './destinationGuides.js';

test('prefers the curated Bengaluru guide when duplicate city guides are returned', () => {
  const results = [
    { slug: 'bengaluru-green-escape', title: "Bengaluru: The Garden City's Green Escape" },
    { slug: 'bangalore', title: 'Bengaluru (Bangalore): Garden City & Living Culture' },
    { slug: 'my-bangalore-weekend', title: 'My Bangalore Weekend Diary' },
  ];

  assert.deepEqual(
    deduplicateDestinationGuides(results).map(({ slug }) => slug),
    ['bangalore', 'my-bangalore-weekend']
  );
});

test('keeps one Bengaluru guide when no canonical city guide is returned', () => {
  const results = [
    { slug: 'bengaluru-one', title: 'Bengaluru: First Guide' },
    { slug: 'bangalore-two', title: 'Bangalore: Second Guide' },
    { slug: 'mysore', title: 'Mysore Guide' },
  ];

  assert.deepEqual(
    deduplicateDestinationGuides(results).map(({ slug }) => slug),
    ['bengaluru-one', 'mysore']
  );
});

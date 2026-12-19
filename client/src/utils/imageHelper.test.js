import test from 'node:test';
import assert from 'node:assert/strict';
import { getCleanPostImage } from './imageHelper.js';

test('uses distinct destination images for Aare Ware and Konkan despite stale post images', () => {
  const aareWareImage = getCleanPostImage({
    slug: 'aare-ware-beach',
    title: 'Aare Ware Beach: Virgin Coastal Haven of Konkan',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e',
  });
  const konkanImage = getCleanPostImage({
    slug: 'konkan',
    title: 'Konkan Coast',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e',
  });

  assert.match(aareWareImage, /Aare_Ware_Beach/);
  assert.match(konkanImage, /Ratnagiri/);
  assert.notEqual(aareWareImage, konkanImage);
});

test('uses a Lonavala-specific destination image instead of a stale stock image', () => {
  const image = getCleanPostImage({
    slug: 'lonavala',
    title: 'Lonavala: The Monsoon Gateway',
    image: 'https://images.unsplash.com/photo-1626301330441-df07153f06da',
  });

  assert.match(image, /Lonavala_Hills_seen_from_train/);
});

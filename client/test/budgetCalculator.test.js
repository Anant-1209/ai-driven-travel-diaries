import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateBudgetTotals,
  isValidCustomTravelerCount,
  MAX_CUSTOM_TRAVELERS,
} from '../src/utils/budgetCalculator.js';

test('custom traveler count accepts whole numbers above six up to the configured limit', () => {
  assert.equal(isValidCustomTravelerCount(7), true);
  assert.equal(isValidCustomTravelerCount(MAX_CUSTOM_TRAVELERS), true);
  assert.equal(isValidCustomTravelerCount(6), false);
  assert.equal(isValidCustomTravelerCount(MAX_CUSTOM_TRAVELERS + 1), false);
  assert.equal(isValidCustomTravelerCount(7.5), false);
});

test('budget estimate scales for custom groups and accounts for shared hotel rooms', () => {
  const six = calculateBudgetTotals({ dailyBase: 3200, travelers: 6, days: 3 });
  const seven = calculateBudgetTotals({ dailyBase: 3200, travelers: 7, days: 3 });

  assert.equal(seven.totalHotel, 11520);
  assert.equal(seven.totalFood, 16800);
  assert.equal(seven.totalTransit, 13440);
  assert.equal(seven.totalTickets, 6720);
  assert.equal(seven.adjustedTotal, 48480);
  assert.ok(seven.adjustedTotal > six.adjustedTotal);
});

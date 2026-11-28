import { MAX_EXPENSES, MAX_MEMBERS } from '../models/trip.model.js';
import { errorHandler } from '../utils/error.js';
import { getOwnedTrip, getPlaceInsightsService } from './trip.service.js';

// Works in paise so shares always add up exactly; any leftover paisa goes to the first people in the split.
const shareOf = (amountINR, people) => {
  const total = Math.round(amountINR * 100);
  const base = Math.floor(total / people.length);
  let remainder = total - base * people.length;
  return people.map((name) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return [name, base + extra];
  });
};

// Fewest payments: repeatedly settle the largest debtor against the largest creditor.
export const computeSettlement = (members, expenses) => {
  const balance = new Map(members.map((m) => [m, { paid: 0, share: 0 }]));
  for (const expense of expenses) {
    const payer = balance.get(expense.paidBy);
    if (payer) payer.paid += Math.round(expense.amountINR * 100);
    for (const [name, paise] of shareOf(expense.amountINR, expense.splitAmong)) {
      const person = balance.get(name);
      if (person) person.share += paise;
    }
  }

  const people = [...balance].map(([name, { paid, share }]) => ({ name, paid, share, net: paid - share }));
  const creditors = people.filter((p) => p.net > 0).map((p) => ({ ...p }));
  const debtors = people.filter((p) => p.net < 0).map((p) => ({ ...p, net: -p.net }));
  const transfers = [];
  while (creditors.length && debtors.length) {
    creditors.sort((a, b) => b.net - a.net);
    debtors.sort((a, b) => b.net - a.net);
    const amount = Math.min(creditors[0].net, debtors[0].net);
    // Sub-rupee leftovers from rounding aren't worth a payment.
    if (amount >= 100) transfers.push({ from: debtors[0].name, to: creditors[0].name, amountINR: Math.round(amount / 100) });
    creditors[0].net -= amount;
    debtors[0].net -= amount;
    if (creditors[0].net === 0) creditors.shift();
    if (debtors[0].net === 0) debtors.shift();
  }

  const rupees = (paise) => Math.round(paise) / 100;
  return {
    totalINR: rupees(people.reduce((sum, p) => sum + p.paid, 0)),
    people: people.map((p) => ({ name: p.name, paidINR: rupees(p.paid), shareINR: rupees(p.share), balanceINR: rupees(p.net) })),
    transfers,
  };
};

const expenseView = (trip) => ({
  members: trip.members,
  expenses: [...trip.expenses].sort((a, b) => b.createdAt - a.createdAt),
  settlement: computeSettlement(trip.members, trip.expenses),
});

export const getExpensesService = async (tripId, user) => expenseView(await getOwnedTrip(tripId, user));

export const setMembersService = async (tripId, user, members) => {
  const trip = await getOwnedTrip(tripId, user);
  const names = [...new Set(members.map((m) => m.trim()).filter(Boolean))];
  if (names.length > MAX_MEMBERS) throw errorHandler(400, `Up to ${MAX_MEMBERS} people per trip`);
  const removedWithExpenses = trip.members.filter(
    (m) => !names.includes(m) && trip.expenses.some((e) => e.paidBy === m || e.splitAmong.includes(m))
  );
  if (removedWithExpenses.length) {
    throw errorHandler(400, `${removedWithExpenses.join(', ')} still has expenses. Delete those first.`);
  }
  trip.members = names;
  await trip.save();
  return expenseView(trip);
};

export const addExpenseService = async (tripId, user, { item, label, amountINR, paidBy, splitAmong }) => {
  const trip = await getOwnedTrip(tripId, user);
  if (trip.expenses.length >= MAX_EXPENSES) throw errorHandler(400, `Up to ${MAX_EXPENSES} expenses per trip`);
  const split = splitAmong?.length ? [...new Set(splitAmong)] : trip.members;
  const unknown = [paidBy, ...split].filter((name) => !trip.members.includes(name));
  if (unknown.length) throw errorHandler(400, `Add ${[...new Set(unknown)].join(', ')} to the group first`);
  if (!split.length) throw errorHandler(400, 'Add the people on this trip first');
  trip.expenses.push({ item, label: label || '', amountINR, paidBy, splitAmong: split });
  await trip.save();
  return expenseView(trip);
};

export const deleteExpenseService = async (tripId, user, expenseId) => {
  const trip = await getOwnedTrip(tripId, user);
  const expense = trip.expenses.id(expenseId);
  if (!expense) throw errorHandler(404, 'Expense not found');
  expense.deleteOne();
  await trip.save();
  return expenseView(trip);
};

// Compares a quote against what travelers actually paid recently.
export const priceCheckService = async (place, item, amountINR) => {
  const insights = await getPlaceInsightsService(place);
  const fair = insights.fairPrices?.find((p) => p.item === item);
  if (!fair) return { verdict: 'unknown', message: 'Not enough traveler reports for this yet.' };
  const base = { low: fair.low, high: fair.high, typical: fair.typical, reports: fair.reports, label: fair.label };
  // A small margin above/below the reported range still counts as fair (seasonal and bargaining noise).
  if (amountINR > fair.high * 1.15) {
    const over = Math.round(((amountINR - fair.typical) / fair.typical) * 100);
    return { ...base, verdict: 'high', message: `About ${over}% above what travelers usually pay. Try bargaining.` };
  }
  if (amountINR < fair.low * 0.85) {
    return { ...base, verdict: 'low', message: 'Cheaper than usual. Check what is included before you agree.' };
  }
  return { ...base, verdict: 'fair', message: 'This is in line with what travelers paid.' };
};

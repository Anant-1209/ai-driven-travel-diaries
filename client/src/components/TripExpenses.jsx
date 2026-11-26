import { Button, Select, TextInput } from 'flowbite-react';
import { useEffect, useState } from 'react';
import { PRICE_ITEMS, formatINR } from '../utils/travelData';
import { whatsappUrl } from '../utils/share';

const EXPENSE_ITEMS = [...PRICE_ITEMS, { value: 'other', label: 'Other' }];
const itemLabel = (value) => EXPENSE_ITEMS.find((i) => i.value === value)?.label || value;

const settlementText = (trip, settlement) =>
  [
    `💸 ${trip.title}: who owes whom`,
    `Total spent: ${formatINR(settlement.totalINR)}`,
    ...settlement.transfers.map((t) => `• ${t.from} pays ${t.to} ${formatINR(t.amountINR)}`),
    settlement.transfers.length ? '' : 'Everyone is settled up 🎉',
  ].join('\n');

export default function TripExpenses({ trip, onChange }) {
  const [data, setData] = useState(null);
  const [newMember, setNewMember] = useState('');
  const [form, setForm] = useState({ item: 'stay_night', label: '', amountINR: '', paidBy: '', splitAmong: [] });
  const [error, setError] = useState(null);

  const apply = (next) => {
    setData(next);
    onChange?.(next.expenses);
    setForm((f) => ({
      ...f,
      paidBy: next.members.includes(f.paidBy) ? f.paidBy : next.members[0] || '',
      splitAmong: f.splitAmong.filter((m) => next.members.includes(m)),
    }));
  };

  const call = async (url, options) => {
    setError(null);
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.message || 'Something went wrong. Please try again.');
      return false;
    }
    apply(body);
    return true;
  };

  useEffect(() => {
    call(`/api/trip/${trip._id}/expenses`, { method: 'GET' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip._id]);

  if (!data) return null;

  const saveMembers = (members) =>
    call(`/api/trip/${trip._id}/members`, { method: 'PUT', body: JSON.stringify({ members }) });

  const addMember = async (e) => {
    e.preventDefault();
    if (!newMember.trim()) return;
    if (await saveMembers([...data.members, newMember.trim()])) setNewMember('');
  };

  const addExpense = async (e) => {
    e.preventDefault();
    const ok = await call(`/api/trip/${trip._id}/expenses`, {
      method: 'POST',
      body: JSON.stringify({
        item: form.item,
        ...(form.label.trim() && { label: form.label.trim() }),
        amountINR: Number(form.amountINR),
        paidBy: form.paidBy,
        ...(form.splitAmong.length && { splitAmong: form.splitAmong }),
      }),
    });
    if (ok) setForm((f) => ({ ...f, label: '', amountINR: '' }));
  };

  const toggleSplit = (name) =>
    setForm((f) => ({
      ...f,
      splitAmong: f.splitAmong.includes(name) ? f.splitAmong.filter((m) => m !== name) : [...f.splitAmong, name],
    }));

  const { settlement } = data;

  return (
    <section className='print:hidden mt-6 p-5 rounded-2xl border border-slate-200 dark:border-slate-700'>
      <h2 className='text-lg font-bold'>Split trip expenses</h2>
      <p className='text-sm text-slate-500'>
        Log who paid for what. We work out who owes whom with the fewest payments. Only you can see this.
      </p>

      <div className='mt-4'>
        <p className='text-sm font-semibold mb-2'>Who&apos;s sharing costs?</p>
        <div className='flex flex-wrap gap-2'>
          {data.members.map((name) => (
            <span key={name} className='flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-sm'>
              {name}
              <button
                type='button'
                aria-label={`Remove ${name}`}
                onClick={() => saveMembers(data.members.filter((m) => m !== name))}
                className='text-slate-400 hover:text-red-500'
              >
                ×
              </button>
            </span>
          ))}
        </div>
        {data.members.length < 12 && (
          <form onSubmit={addMember} className='flex gap-2 mt-2 max-w-sm'>
            <TextInput
              sizing='sm'
              className='flex-1'
              maxLength={30}
              placeholder='Add a name, e.g. Asha'
              value={newMember}
              onChange={(e) => setNewMember(e.target.value)}
            />
            <Button type='submit' size='sm' color='light'>
              Add
            </Button>
          </form>
        )}
      </div>

      {data.members.length > 0 && (
        <form onSubmit={addExpense} className='mt-5 grid sm:grid-cols-2 gap-3'>
          <Select value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })}>
            {EXPENSE_ITEMS.map((i) => (
              <option key={i.value} value={i.value}>
                {i.label}
              </option>
            ))}
          </Select>
          <TextInput
            maxLength={80}
            placeholder='Note (optional), e.g. Houseboat night 1'
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <TextInput
            type='number'
            min={1}
            step='any'
            required
            placeholder='Amount ₹'
            value={form.amountINR}
            onChange={(e) => setForm({ ...form, amountINR: e.target.value })}
          />
          <Select value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value })}>
            {data.members.map((m) => (
              <option key={m} value={m}>
                Paid by {m}
              </option>
            ))}
          </Select>
          <div className='sm:col-span-2 flex flex-wrap items-center gap-2 text-sm'>
            <span className='text-slate-500'>Split between:</span>
            {data.members.map((m) => (
              <label key={m} className='flex items-center gap-1'>
                <input
                  type='checkbox'
                  className='rounded text-teal-600'
                  checked={form.splitAmong.length === 0 || form.splitAmong.includes(m)}
                  onChange={() =>
                    form.splitAmong.length === 0
                      ? setForm({ ...form, splitAmong: data.members.filter((x) => x !== m) })
                      : toggleSplit(m)
                  }
                />
                {m}
              </label>
            ))}
          </div>
          <Button type='submit' size='sm' gradientDuoTone='tealToLime' className='sm:col-span-2 justify-self-start'>
            Add expense
          </Button>
        </form>
      )}

      {error && <p className='text-sm text-red-600 mt-3'>{error}</p>}

      {data.expenses.length > 0 && (
        <>
          <ul className='mt-5 divide-y divide-slate-100 dark:divide-slate-800 text-sm'>
            {data.expenses.map((e) => (
              <li key={e._id} className='py-2 flex items-center gap-3'>
                <span className='flex-1'>
                  <span className='font-medium'>{e.label || itemLabel(e.item)}</span>
                  <span className='text-slate-500'>
                    {' '}
                    · {e.paidBy} paid · split {e.splitAmong.length === data.members.length ? 'by all' : e.splitAmong.join(', ')}
                  </span>
                </span>
                <span className='font-semibold'>{formatINR(e.amountINR)}</span>
                <button
                  type='button'
                  aria-label='Delete expense'
                  onClick={() => call(`/api/trip/${trip._id}/expenses/${e._id}`, { method: 'DELETE' })}
                  className='text-slate-400 hover:text-red-500'
                >
                  ×
                </button>
              </li>
            ))}
          </ul>

          <div className='mt-5 p-4 rounded-xl bg-teal-50 dark:bg-slate-800'>
            <p className='font-bold'>Total spent: {formatINR(settlement.totalINR)}</p>
            <div className='grid sm:grid-cols-2 gap-1 mt-2 text-sm'>
              {settlement.people.map((p) => (
                <p key={p.name}>
                  {p.name}: paid {formatINR(p.paidINR)}, share {formatINR(p.shareINR)}{' '}
                  <span className={p.balanceINR >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                    ({p.balanceINR >= 0 ? 'gets back' : 'owes'} {formatINR(Math.abs(p.balanceINR))})
                  </span>
                </p>
              ))}
            </div>
            <ul className='mt-3 space-y-1 font-semibold'>
              {settlement.transfers.length === 0 ? (
                <li>Everyone is settled up 🎉</li>
              ) : (
                settlement.transfers.map((t) => (
                  <li key={`${t.from}-${t.to}`}>
                    {t.from} → {t.to}: {formatINR(t.amountINR)}
                  </li>
                ))
              )}
            </ul>
            <a
              href={whatsappUrl(settlementText(trip, settlement))}
              target='_blank'
              rel='noopener noreferrer'
              className='inline-block mt-3 px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold'
            >
              Send summary on WhatsApp
            </a>
          </div>
        </>
      )}
    </section>
  );
}

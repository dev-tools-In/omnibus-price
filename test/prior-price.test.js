'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { priorPrice } = require('..');

const h = (...rows) => rows.map(([from, price, extra]) => ({ from, price, ...extra }));
const base = h(['2026-01-01', 10000], ['2026-06-01', 8000]);

test('first day of a sale: the price before the sale, not the sale price', () => {
  const r = priorPrice({ history: base, at: '2026-06-01' });
  assert.equal(r.status, 'ok');
  assert.equal(r.priorPrice, 10000);
  assert.equal(r.price, 8000);
  assert.equal(r.canClaim, true);
  assert.deepEqual(r.discount, { amount: 2000, percent: 20 });
  assert.equal(r.reducedAt, '2026-06-01T00:00:00.000Z');
  assert.equal(r.reducedAtInferred, true);
});

test('a sale longer than 30 days keeps the same prior price', () => {
  assert.equal(priorPrice({ history: base, at: '2026-08-15' }).priorPrice, 10000);
});

test('an earlier promotion inside the 30 days counts', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-05-12', 7000], ['2026-05-14', 10000], ['2026-06-01', 8000]), at: '2026-06-05' });
  assert.equal(r.priorPrice, 7000);
  assert.equal(r.canClaim, false);
  assert.equal(r.discount, null);
  assert.equal(r.reason, 'price-not-below-prior');
});

test('a promotion that ended exactly 30 days before does not count, one day less does', () => {
  const run = (end) => priorPrice({ history: h(['2026-01-01', 10000], ['2026-04-01', 5000], [end, 10000], ['2026-06-01', 8000]), at: '2026-06-01' }).priorPrice;
  assert.equal(run('2026-05-02'), 10000);
  assert.equal(run('2026-05-03'), 5000);
});

test('30 days are calendar days in the shop time zone across a clock change', () => {
  const run = (rows) => priorPrice({ history: h(...rows), at: rows.at(-1)[0], timeZone: 'Europe/Berlin' });
  const spring = run([['2026-01-01', 10000], ['2026-03-01', 5000], ['2026-03-10', 10000], ['2026-04-09', 8000]]);
  assert.equal(spring.priorPrice, 10000);
  assert.equal(spring.windowStart, '2026-03-09T23:00:00.000Z');
  const autumn = run([['2026-01-01', 10000], ['2026-10-01', 5000], ['2026-10-09T22:30:00Z', 10000], ['2026-11-09', 8000]]);
  assert.equal(autumn.priorPrice, 5000);
});

test('saving the same price again does not make the sale its own reference', () => {
  const r = priorPrice({ history: [...base, { from: '2026-06-03', price: 8000 }, { from: '2026-06-04', price: 8000 }], at: '2026-06-05' });
  assert.equal(r.priorPrice, 10000);
  assert.equal(r.reducedAt, '2026-06-01T00:00:00.000Z');
});

test('a voided price is ignored and the earlier price continues', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-05-20', 500, { voided: true }], ['2026-06-01', 9000]), at: '2026-06-01' });
  assert.equal(r.priorPrice, 10000);
});

test('missing history gives unknown, never the sale price', () => {
  const r = priorPrice({ history: h(['2026-06-01', 8000]), at: '2026-06-05' });
  assert.equal(r.status, 'unknown');
  assert.equal(r.reason, 'history-incomplete');
  assert.equal(r.priorPrice, null);
  assert.equal(r.canClaim, false);
  assert.equal(priorPrice({ history: [], at: '2026-06-05' }).reason, 'history-incomplete');
});

test('partial history gives unknown and reports the lowest price it saw', () => {
  const r = priorPrice({ history: h(['2026-05-20', 10000], ['2026-06-01', 8000]), at: '2026-06-01' });
  assert.equal(r.status, 'unknown');
  assert.equal(r.lowestKnown, 10000);
});

test('scheduled future prices are ignored', () => {
  const r = priorPrice({ history: [...base, { from: '2026-07-01', price: 100 }], at: '2026-06-05' });
  assert.equal(r.price, 8000);
  assert.equal(r.priorPrice, 10000);
});

test('entries may come in any order; the last entry wins at one timestamp', () => {
  assert.equal(priorPrice({ history: [...base].reverse(), at: '2026-06-05' }).priorPrice, 10000);
  const r = priorPrice({ history: h(['2026-01-01', 100], ['2026-01-01', 10000], ['2026-06-01', 8000]), at: '2026-06-01' });
  assert.equal(r.priorPrice, 10000);
});

test('no reduction: price unchanged, raised, or product not for sale', () => {
  assert.equal(priorPrice({ history: h(['2026-01-01', 8000], ['2026-06-01', 9000]), at: '2026-06-02' }).status, 'no-reduction');
  assert.equal(priorPrice({ history: h(['2026-01-01', 8000], ['2026-06-01', 9000]), at: '2026-06-02' }).reason, 'price-went-up');
  const r = priorPrice({ history: h(['2026-01-01', 8000], ['2026-06-01', null]), at: '2026-06-02' });
  assert.equal(r.status, 'no-reduction');
  assert.equal(r.reason, 'not-for-sale');
});

test('a planned price is checked before it goes live', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000]), price: 7500, at: '2026-06-01' });
  assert.equal(r.priorPrice, 10000);
  assert.equal(r.discount.percent, 25);
});

test('percent is rounded down so it never overstates the saving', () => {
  const pct = (was, now) => priorPrice({ history: h(['2026-01-01', was]), price: now, at: '2026-06-01' }).discount.percent;
  assert.equal(pct(10000, 7001), 29);
  assert.equal(pct(100, 71), 29);
  assert.equal(pct(Number.MAX_SAFE_INTEGER, 1), 99);
});

test('steps down: first reduction where allowed, latest step in Poland, Spain or with no country', () => {
  const history = h(['2026-01-01', 10000], ['2026-06-01', 9000], ['2026-06-10', 7000]);
  const run = (country) => priorPrice({ history, reducedAt: '2026-06-01', at: '2026-06-12', country });
  assert.equal(run('DE').priorPrice, 10000);
  assert.equal(run('DE').progressive, true);
  for (const c of ['PL', 'ES', undefined]) {
    assert.equal(run(c).priorPrice, 9000, String(c));
    assert.equal(run(c).progressive, false);
    assert.equal(run(c).reducedAt, '2026-06-10T00:00:00.000Z');
  }
});

test('without reducedAt an old price cut is not treated as part of the sale', () => {
  const r = priorPrice({ history: h(['2026-01-01', 12000], ['2026-05-20', 10000], ['2026-06-01', 8000]), at: '2026-06-02', country: 'DE' });
  assert.equal(r.priorPrice, 10000);
});

test('a price rise or a gap during the sale ends the reduction', () => {
  const up = priorPrice({ history: h(['2026-01-01', 10000], ['2026-06-01', 7000], ['2026-06-05', 8000]), reducedAt: '2026-06-01', at: '2026-06-06', country: 'DE' });
  assert.equal(up.status, 'no-reduction');
  assert.equal(up.reason, 'reduction-interrupted');
  const gap = priorPrice({ history: h(['2026-01-01', 10000], ['2026-06-01', 7000], ['2026-06-05', null], ['2026-06-08', 7000]), reducedAt: '2026-06-01', at: '2026-06-09', country: 'DE' });
  assert.equal(gap.reason, 'reduction-interrupted');
});

test('reducedAt later than the real price change is reported, not trusted', () => {
  const r = priorPrice({ history: base, reducedAt: '2026-06-02', at: '2026-06-03' });
  assert.equal(r.canClaim, false);
  assert.equal(r.reason, 'price-already-applied');
});

test('time off sale does not count towards the 30 days', () => {
  const history = h(['2025-01-01', 6000], ['2025-08-01', 10000], ['2025-08-21', null], ['2026-05-22', 10000], ['2026-06-01', 8000]);
  const r = priorPrice({ history, at: '2026-06-01' });
  assert.equal(r.priorPrice, 10000);
  assert.equal(r.windowStart, '2025-08-01T00:00:00.000Z');
  const oneDayLess = priorPrice({ history: h(['2025-01-01', 6000], ['2025-08-02', 10000], ['2025-08-21', null], ['2026-05-22', 10000], ['2026-06-01', 8000]), at: '2026-06-01' });
  assert.equal(oneDayLess.priorPrice, 6000);
});

test('new product: national rule decides', () => {
  const run = (country, since) => priorPrice({ history: h([since, 10000], ['2026-06-01', 8000]), onSaleSince: since, at: '2026-06-01', country });
  assert.equal(run('PL', '2026-05-30').priorPrice, 10000);
  assert.equal(run('BE', '2026-05-25').priorPrice, 10000);
  assert.equal(run('BE', '2026-05-26').reason, 'new-product-too-recent');
  assert.equal(run('HU', '2026-05-17').status, 'ok');
  assert.equal(run('HU', '2026-05-18').status, 'unknown');
  assert.equal(run('DE', '2026-05-10').reason, 'new-product-no-national-rule');
  assert.equal(run('ES', '2026-05-10').reason, 'national-rule-not-confirmed');
  assert.equal(run(undefined, '2026-05-10').reason, 'new-product-no-national-rule');
  assert.equal(run('DE', '2026-05-02').status, 'ok');
});

test('history that starts after onSaleSince is incomplete', () => {
  const r = priorPrice({ history: h(['2026-05-28', 10000], ['2026-06-01', 8000]), onSaleSince: '2026-05-10', at: '2026-06-01', country: 'PL' });
  assert.equal(r.reason, 'history-incomplete');
});

test('perishable goods: exempt, last price, shorter period or the general rule', () => {
  const history = h(['2026-01-01', 10000], ['2026-05-20', 6000], ['2026-05-22', 10000], ['2026-06-01', 8000]);
  const run = (country) => priorPrice({ history, at: '2026-06-01', country, perishable: true });
  assert.equal(run('DE').status, 'exempt');
  assert.equal(run('DE').priorPrice, null);
  assert.equal(run('PL').priorPrice, 10000);
  assert.equal(run('BG').priorPrice, 10000);
  assert.equal(run('RO').priorPrice, 10000);
  assert.equal(run('DK').priorPrice, 6000);
  assert.equal(run('IE').priorPrice, 6000);
  assert.equal(run(undefined).priorPrice, 6000);
});

test('currencies and channels are never mixed', () => {
  const history = [
    { from: '2026-01-01', price: 10000, currency: 'EUR' }, { from: '2026-01-01', price: 4000, currency: 'BGN' },
    { from: '2026-06-01', price: 8000, currency: 'EUR' },
  ];
  assert.throws(() => priorPrice({ history, at: '2026-06-01' }), /more than one currency/);
  assert.equal(priorPrice({ history, at: '2026-06-01', currency: 'EUR' }).priorPrice, 10000);
  const channels = [{ from: '2026-01-01', price: 10000, channel: 'web' }, { from: '2026-05-20', price: 3000, channel: 'outlet' }, { from: '2026-06-01', price: 8000, channel: 'web' }];
  assert.equal(priorPrice({ history: channels, at: '2026-06-01', channel: 'web' }).priorPrice, 10000);
  assert.throws(() => priorPrice({ history: channels, at: '2026-06-01' }), /more than one channel/);
  assert.throws(() => priorPrice({ history: base, at: '2026-06-01', currency: 'EUR' }), /has no currency/);
});

test('bad input is rejected with a clear message', () => {
  const run = (o) => () => priorPrice({ history: base, at: '2026-06-01', ...o });
  assert.throws(run({ history: h(['2026-01-01', 99.99]) }), /integer.*minor units/i);
  assert.throws(run({ history: h(['2026-01-01', -1]) }), /integer.*minor units/i);
  assert.throws(run({ history: h(['2026-01-01', '100']) }), /integer.*minor units/i);
  assert.throws(run({ history: h(['2026-01-01T10:00:00', 100]) }), /time zone/);
  assert.throws(run({ history: h(['2026-02-30', 100]) }), /not a valid date/);
  assert.throws(run({ country: 'UK' }), /Unsupported country/);
  assert.throws(run({ country: 'de' }), /Unsupported country/);
  assert.throws(run({ timeZone: 'Mars/Base' }), /time zone/);
  assert.throws(run({ reducedAt: '2026-07-01' }), /reducedAt is after at/);
  assert.throws(run({ onSaleSince: '2026-03-01' }), /before onSaleSince/);
  assert.throws(run({ reducedat: '2026-06-01' }), /Unknown option "reducedat"/);
  assert.throws(() => priorPrice(), /history/);
});

test('input is not changed', () => {
  const history = Object.freeze(base.map(Object.freeze));
  priorPrice({ history, at: '2026-06-01' });
});

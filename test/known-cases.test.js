'use strict';
// Official examples, and bugs reported in real shop software.
const test = require('node:test');
const assert = require('node:assert/strict');
const { priorPrice } = require('..');

const h = (...rows) => rows.map(([from, price, extra]) => ({ from, price, ...extra }));

test('Court of Justice C-330/23 (Aldi Süd): no claim against the last selling price', () => {
  const bananas = priorPrice({ history: h(['2026-01-01', 129], ['2026-05-20', 169]), price: 129, at: '2026-06-01', country: 'DE' });
  assert.equal(bananas.priorPrice, 129);
  assert.equal(bananas.canClaim, false);
  const pineapple = priorPrice({ history: h(['2026-01-01', 139], ['2026-05-20', 169]), price: 149, at: '2026-06-01', country: 'DE' });
  assert.equal(pineapple.priorPrice, 139);
  assert.equal(pineapple.canClaim, false);
});

test('Commission guidance 2.1: 50 % off is counted from 100, not from the last price of 160', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-05-20', 16000]), price: 5000, at: '2026-06-01' });
  assert.equal(r.priorPrice, 10000);
  assert.equal(r.discount.percent, 50);
});

test('Commission guidance 4.3: 10, 20 and 30 % steps keep the first prior price', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-06-01', 9000], ['2026-06-08', 8000], ['2026-06-15', 7000]), reducedAt: '2026-06-01', at: '2026-06-20', country: 'FR' });
  assert.equal(r.priorPrice, 10000);
  assert.equal(r.discount.percent, 30);
});

test('Commission guidance 4.3: the same offer every Sunday is measured against the last Sunday', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-12-06', 8000], ['2026-12-07', 10000], ['2026-12-13', 8000]), at: '2026-12-13', country: 'FR' });
  assert.equal(r.priorPrice, 8000);
  assert.equal(r.canClaim, false);
});

// https://imagewize.com/woocommerce-omnibus-lowest-price-plugins-tested/
test('WooCommerce plugin test: 175 with history, unknown without', () => {
  assert.equal(priorPrice({ history: h(['2026-01-01', 17500], ['2026-12-09', 14000]), at: '2026-12-09' }).priorPrice, 17500);
  assert.equal(priorPrice({ history: h(['2026-12-09', 14000]), at: '2026-12-09' }).priorPrice, null);
});

// https://github.com/open-mercato/open-mercato/issues/6416
test('open-mercato 6416: several changes within minutes', () => {
  const r = priorPrice({ history: h(['2026-01-01', 16800], ['2026-11-10T10:00:00Z', 7900], ['2026-11-10T10:03:00Z', 16800], ['2026-11-10T10:05:00Z', 8900]), at: '2026-11-10T10:06:00Z' });
  assert.equal(r.priorPrice, 7900);
});

// https://github.com/open-mercato/open-mercato/issues/6419
test('open-mercato 6419: an undone typo does not count', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-11-10T10:00:00Z', 500, { voided: true }], ['2026-11-20', 9000]), at: '2026-11-20' });
  assert.equal(r.priorPrice, 10000);
});

// https://github.com/open-mercato/open-mercato/issues/6420
test('open-mercato 6420: saving the sale price twice', () => {
  const r = priorPrice({ history: h(['2026-01-01', 10000], ['2026-11-10', 8000], ['2026-11-11', 8000]), at: '2026-11-12' });
  assert.equal(r.priorPrice, 10000);
});

test('a product that was off sale for over 30 days before the reduction', () => {
  const r = priorPrice({ history: h(['2025-01-01', 10000], ['2025-09-01', null], ['2026-06-01', 7000]), at: '2026-06-01' });
  assert.equal(r.priorPrice, 10000);
});

test('launched at the "sale" price: there is nothing to reduce from', () => {
  const r = priorPrice({ history: h(['2026-06-01', 7000]), onSaleSince: '2026-06-01', at: '2026-06-02', country: 'PL' });
  assert.equal(r.status, 'no-reduction');
  assert.equal(r.reason, 'no-earlier-price');
});

test('known for longer than 30 days but offered for less', () => {
  const r = priorPrice({ history: h(['2026-03-01', 10000], ['2026-03-10', null], ['2026-05-25', 10000], ['2026-06-01', 7000]), onSaleSince: '2026-03-01', at: '2026-06-01', country: 'PL' });
  assert.equal(r.reason, 'offered-under-30-days');
  assert.equal(r.lowestKnown, 10000);
});

test('matches a plain day-by-day calculation on 5,000 random histories', () => {
  let seed = 20261222;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
  const DAY = 86400000;
  const start = Date.UTC(2026, 0, 1);
  let claims = 0;
  for (let run = 0; run < 5000; run += 1) {
    const days = 90;
    const daily = [];
    const history = [];
    let price = 1000 + rnd(5) * 100;
    for (let d = 0; d < days; d += 1) {
      if (d === 0 || rnd(12) === 0) { price = 1000 + rnd(8) * 100; history.push({ from: start + d * DAY, price }); }
      daily.push(price);
    }
    const last = days - 1;
    let changed = last;
    while (changed > 0 && daily[changed - 1] === daily[last]) changed -= 1;
    const r = priorPrice({ history: history.sort(() => rnd(3) - 1), at: start + last * DAY });
    if (changed === 0) assert.equal(r.status, 'unknown');
    else if (daily[changed - 1] < daily[last]) assert.equal(r.reason, 'price-went-up');
    else if (changed < 30) assert.equal(r.status, 'unknown');
    else {
      const expected = Math.min(...daily.slice(changed - 30, changed));
      assert.equal(r.priorPrice, expected);
      assert.equal(r.canClaim, daily[last] < expected);
      claims += 1;
    }
  }
  assert.ok(claims > 1000, `only ${claims} full comparisons`);
});

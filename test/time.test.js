'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { priorPrice } = require('..');
const { createClock } = require('../lib/time');

const start = (date, timeZone) => new Date(createClock(timeZone).parse(date, 'at')).toISOString();

test('a day whose midnight is skipped starts when the clocks change', () => {
  // 28 March 23:59:59 is followed by 29 March 01:00 in the Azores.
  assert.equal(start('2026-03-29', 'Atlantic/Azores'), '2026-03-29T01:00:00.000Z');
});

test('a day whose midnight happens twice starts at the first one', () => {
  assert.equal(start('2026-10-25', 'Atlantic/Azores'), '2026-10-25T00:00:00.000Z');
});

test('ordinary days around a clock change are unaffected', () => {
  assert.equal(start('2026-03-29', 'Europe/Berlin'), '2026-03-28T23:00:00.000Z');
  assert.equal(start('2026-03-30', 'Europe/Berlin'), '2026-03-29T22:00:00.000Z');
  assert.equal(start('2026-10-26', 'Europe/Berlin'), '2026-10-25T23:00:00.000Z');
});

test('a price that ended before a skipped midnight is outside the 30 days', () => {
  const r = priorPrice({
    history: [
      { from: '2026-01-01', price: 10000 },
      { from: '2026-03-01', price: 6000 },
      { from: '2026-03-29T00:30:00Z', price: 10000 }, // 23:30 on 28 March
      { from: '2026-04-28', price: 8000 },
    ],
    at: '2026-04-28',
    timeZone: 'Atlantic/Azores',
  });
  assert.equal(r.windowStart, '2026-03-29T01:00:00.000Z');
  assert.equal(r.priorPrice, 10000);
});

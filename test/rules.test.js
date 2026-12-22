'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { countryRules } = require('..');

const pick = (f) => Object.keys(countryRules).filter((c) => f(countryRules[c])).sort().join(' ');

test('covers all 27 Member States', () => {
  assert.equal(pick(() => true), 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK');
});

test('step-by-step reductions: everyone except Poland and Spain', () => {
  assert.equal(pick((r) => !r.progressive), 'ES PL');
});

test('new products match COM(2024) 258 final/2, plus Slovakia', () => {
  assert.equal(pick((r) => r.newProduct?.minDays === 0), 'AT CY CZ GR IT LT LU MT NL PL RO SI SK');
  assert.equal(pick((r) => r.newProduct?.minDays === 7), 'BE BG EE LV');
  assert.equal(pick((r) => r.newProduct?.minDays === 15), 'HU');
  assert.equal(pick((r) => r.newProduct === null), 'DE DK FI FR HR IE PT SE');
  assert.equal(pick((r) => r.newProduct === undefined), 'ES');
});

test('perishable goods match COM(2024) 258 final/2, plus Slovakia', () => {
  assert.equal(pick((r) => r.perishable === 'exempt'), 'AT BE CZ DE ES FI FR GR HU IT LT LV SE SK');
  assert.equal(pick((r) => r.perishable === 'last-price'), 'CY EE MT NL PL SI');
  assert.deepEqual(Object.fromEntries(Object.entries(countryRules).filter(([, r]) => r.perishable?.days).map(([c, r]) => [c, r.perishable.days])), { BG: 7, RO: 10, DK: 14, PT: 15 });
  assert.equal(pick((r) => r.perishable === null), 'HR IE LU');
});

test('rules cannot be changed by accident', () => {
  assert.throws(() => { countryRules.DE.progressive = false; }, TypeError);
  assert.throws(() => { countryRules.BG.perishable.days = 1; }, TypeError);
});

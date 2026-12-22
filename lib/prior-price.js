'use strict';

const { createClock } = require('./time');
const { toRuns, checkPrice } = require('./history');
const { rulesFor } = require('./rules');

const PERIOD_DAYS = 30;
const OPTIONS = new Set(['history', 'at', 'price', 'reducedAt', 'onSaleSince', 'country', 'perishable', 'currency', 'channel', 'timeZone']);

// The price in force just before runs[index], looking past any time off sale.
function priceBefore(runs, index) {
  for (let i = index - 1; i >= 0; i -= 1) if (runs[i].price !== null) return runs[i].price;
  return null;
}

// Find which run started the current reduction. Returns { first, last } as indexes, or { reason }.
function findReduction(runs, reducedAt) {
  const last = runs.length - 1;
  if (reducedAt === undefined) {
    const before = priceBefore(runs, last);
    if (before !== null && runs[last].price > before) return { reason: 'price-went-up' };
    return { first: last, last };
  }

  let first = runs.findIndex((run) => run.start >= reducedAt);
  if (first === -1) return { alreadyApplied: true, last };
  while (first <= last) {
    const before = priceBefore(runs, first);
    if (runs[first].price !== null && (before === null || runs[first].price < before)) break;
    first += 1;
  }
  if (first > last) return { reason: 'price-went-up' };
  for (let i = first + 1; i <= last; i += 1) {
    if (runs[i].price === null || runs[i - 1].price === null || runs[i].price > runs[i - 1].price) return { reason: 'reduction-interrupted' };
  }
  return { first, last };
}

// Walk back from `anchor` until the product was for sale for `needed` milliseconds.
function lowestBefore(runs, anchor, needed) {
  let remaining = needed;
  let lowest = null;
  let windowStart = anchor;
  let end = anchor;
  for (let i = runs.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const { price, start } = runs[i];
    if (start >= anchor) continue;
    if (price !== null) {
      const used = Math.min(end - start, remaining);
      remaining -= used;
      windowStart = end - used;
      lowest = lowest === null ? price : Math.min(lowest, price);
    }
    end = start;
  }
  return { lowest, windowStart, complete: remaining === 0 };
}

function discountFrom(prior, price) {
  if (price >= prior) return null;
  const amount = prior - price;
  return { amount, percent: Number((BigInt(amount) * 100n) / BigInt(prior)) };
}

function priorPrice(options = {}) {
  for (const key of Object.keys(options)) if (!OPTIONS.has(key)) throw new TypeError(`Unknown option ${JSON.stringify(key)}.`);
  const rules = rulesFor(options.country);
  const clock = createClock(options.timeZone ?? 'UTC');
  const at = clock.parse(options.at ?? new Date(), 'at');
  const reducedAt = options.reducedAt === undefined ? undefined : clock.parse(options.reducedAt, 'reducedAt');
  const onSaleSince = options.onSaleSince === undefined ? undefined : clock.parse(options.onSaleSince, 'onSaleSince');
  if (reducedAt > at) throw new RangeError('reducedAt is after at.');

  const runs = toRuns(options.history, { clock, at, currency: options.currency, channel: options.channel });
  if (runs.length && runs[0].start < onSaleSince) throw new RangeError('The history has a price from before onSaleSince.');
  if (options.price !== undefined) {
    checkPrice(options.price, 'price');
    if (runs.at(-1)?.start === at) runs.pop();
    if (runs.at(-1)?.price !== options.price) runs.push({ price: options.price, start: at });
  }

  const price = runs.at(-1)?.price ?? null;
  const result = {
    status: 'unknown', reason: null, price, priorPrice: null, canClaim: false, discount: null,
    reducedAt: null, reducedAtInferred: reducedAt === undefined, progressive: false, windowStart: null, lowestKnown: null,
  };
  const stop = (status, reason) => ({ ...result, status, reason });

  if (!runs.length) return stop('unknown', 'history-incomplete');
  if (price === null) return stop('no-reduction', 'not-for-sale');

  const reduction = findReduction(runs, reducedAt);
  if (reduction.reason) return stop('no-reduction', reduction.reason);

  const progressive = rules.progressive && reduction.first < reduction.last;
  const firstStart = reduction.alreadyApplied ? reducedAt : runs[reduction.first].start;
  const anchor = progressive || reduction.alreadyApplied ? firstStart : runs[reduction.last].start;
  result.progressive = progressive;
  result.reducedAt = new Date(anchor).toISOString();

  const finish = (prior) => {
    const discount = discountFrom(prior, price);
    let reason = null;
    if (!discount) reason = reduction.alreadyApplied ? 'price-already-applied' : 'price-not-below-prior';
    return { ...result, status: 'ok', reason, priorPrice: prior, canClaim: discount !== null, discount };
  };

  const perishable = options.perishable ? rules.perishable : null;
  if (perishable === 'exempt') return stop('exempt', 'perishable');
  if (perishable === 'last-price') {
    const before = reduction.alreadyApplied ? price : priceBefore(runs, reduction.first);
    if (before === null) return stop('unknown', 'history-incomplete');
    result.reducedAt = new Date(firstStart).toISOString();
    return finish(before);
  }

  const periodStart = clock.daysBefore(anchor, perishable?.days ?? PERIOD_DAYS);
  const { lowest, windowStart, complete } = lowestBefore(runs, anchor, anchor - periodStart);
  if (lowest !== null) result.windowStart = new Date(windowStart).toISOString();
  if (complete) return finish(lowest);

  result.lowestKnown = lowest;
  if (onSaleSince === undefined || runs[0].start > onSaleSince) return stop('unknown', 'history-incomplete');
  if (lowest === null) return stop('no-reduction', 'no-earlier-price');
  if (onSaleSince <= periodStart) return stop('unknown', 'offered-under-30-days');
  if (rules.newProduct === undefined) return stop('unknown', 'national-rule-not-confirmed');
  if (rules.newProduct === null) return stop('unknown', 'new-product-no-national-rule');
  if (onSaleSince > clock.daysBefore(anchor, rules.newProduct.minDays)) return stop('unknown', 'new-product-too-recent');
  result.lowestKnown = null;
  return finish(lowest);
}

module.exports = { priorPrice };

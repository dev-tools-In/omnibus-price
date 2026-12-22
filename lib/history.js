'use strict';

function checkPrice(price, name) {
  if (!Number.isSafeInteger(price) || price < 0) {
    throw new RangeError(`${name} must be a non-negative integer in minor units (for example 1999 for 19.99), received ${JSON.stringify(price)}.`);
  }
}

// Keep one currency or channel, and refuse to mix them silently.
function select(entries, field, wanted) {
  if (wanted !== undefined) {
    const missing = entries.find((entry) => entry[field] === undefined);
    if (missing) throw new RangeError(`You chose ${field} ${JSON.stringify(wanted)}, but a history entry has no ${field}.`);
    return entries.filter((entry) => entry[field] === wanted);
  }
  if (new Set(entries.map((entry) => entry[field])).size > 1) {
    throw new RangeError(`The history has more than one ${field}. Pass the ${field} to use.`);
  }
  return entries;
}

// Turn raw entries into runs: [{ price, start }], one per real price change, oldest first.
// A null price means the product was not for sale.
function toRuns(history, { clock, at, currency, channel }) {
  if (!Array.isArray(history)) throw new TypeError('history must be an array of { from, price } entries.');
  let entries = history.map((entry, i) => {
    if (entry === null || typeof entry !== 'object') throw new TypeError(`history[${i}] must be an object with from and price.`);
    if (entry.price !== null) checkPrice(entry.price, `history[${i}].price`);
    return { ...entry, start: clock.parse(entry.from, `history[${i}].from`) };
  });
  entries = select(select(entries, 'currency', currency), 'channel', channel);
  entries = entries.filter((entry) => !entry.voided && entry.start <= at).sort((a, b) => a.start - b.start);

  const runs = [];
  for (const { price, start } of entries) {
    if (runs.length && runs.at(-1).start === start) runs.pop();
    if (runs.length && runs.at(-1).price === price) continue;
    runs.push({ price, start });
  }
  while (runs.length && runs[0].price === null) runs.shift();
  return runs;
}

module.exports = { toRuns, checkPrice };

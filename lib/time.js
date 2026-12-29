'use strict';

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

const DAY = 86400000;

function createClock(timeZone) {
  let format;
  try {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
  } catch {
    throw new RangeError(`Unknown time zone ${JSON.stringify(timeZone)}. Use an IANA name such as "Europe/Berlin".`);
  }

  // The local wall-clock time at `ms`, written as if it were UTC.
  function toWall(ms) {
    const p = Object.fromEntries(format.formatToParts(ms).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) + (((ms % 1000) + 1000) % 1000);
  }

  // The moment local clocks show `wall`. If they show it twice, the first one. If they skip it,
  // the same distance after the change, so a skipped midnight gives the first moment of that day.
  function fromWall(wall) {
    const using = (nearby) => wall - (toWall(nearby) - nearby);
    const before = using(wall - DAY);
    const after = using(wall + DAY);
    return toWall(before) !== wall && toWall(after) === wall ? after : before;
  }

  function parse(value, name) {
    if (value instanceof Date || typeof value === 'number') {
      const ms = Number(value);
      if (Number.isNaN(new Date(ms).getTime())) throw new RangeError(`${name} is not a valid date.`);
      return ms;
    }
    if (typeof value !== 'string') throw new TypeError(`${name} must be a Date, a timestamp in milliseconds or an ISO 8601 string.`);
    const match = DATE.exec(value) || DATE_TIME.exec(value);
    if (!match) {
      throw new RangeError(`${name} ${JSON.stringify(value)} must be a date like "2026-06-01" or a time with a time zone like "2026-06-01T10:00:00Z".`);
    }
    const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
    const midnight = Date.UTC(year, month, day);
    const check = new Date(midnight);
    const ms = DATE.test(value) ? midnight : Date.parse(value);
    if (check.getUTCMonth() !== month || check.getUTCDate() !== day || Number.isNaN(ms)) {
      throw new RangeError(`${name} ${JSON.stringify(value)} is not a valid date.`);
    }
    return DATE.test(value) ? fromWall(midnight) : ms;
  }

  // The same local time `days` calendar days earlier.
  function daysBefore(ms, days) {
    const wall = new Date(toWall(ms));
    wall.setUTCDate(wall.getUTCDate() - days);
    return fromWall(wall.getTime());
  }

  return { parse, daysBefore };
}

module.exports = { createClock };

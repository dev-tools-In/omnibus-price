'use strict';

// National choices under Article 6a(3) to (5) of Directive 98/6/EC.
// Source: Commission report COM(2024) 258 final/2 of 11 September 2024, section on price reductions.
// The report does not describe Slovakia's rules for new and perishable goods; those come from the
// Slovak Ministry of Economy's guidance on § 7 of Act 108/2024.
//
// progressive: the prior price may stay fixed while a sale goes down step by step.
// newProduct:  { minDays } when a product on sale for under 30 days may use its lowest price since launch,
//              null when the country did not adopt this option, undefined when no source confirms the rule.
// perishable:  'exempt', 'last-price', { days } for a shorter period, null when the general rule applies.

const SINCE_LAUNCH = { minDays: 0 };
const rule = (newProduct, perishable, progressive = true) => ({ progressive, newProduct, perishable });

const countryRules = {
  AT: rule(SINCE_LAUNCH, 'exempt'),
  BE: rule({ minDays: 7 }, 'exempt'),
  BG: rule({ minDays: 7 }, { days: 7 }),
  CY: rule(SINCE_LAUNCH, 'last-price'),
  CZ: rule(SINCE_LAUNCH, 'exempt'),
  DE: rule(null, 'exempt'),
  DK: rule(null, { days: 14 }),
  EE: rule({ minDays: 7 }, 'last-price'),
  // Spain's Article 20 of Ley 7/1996 only says "articles put on sale for the first time", with no period.
  ES: rule(undefined, 'exempt', false),
  FI: rule(null, 'exempt'),
  FR: rule(null, 'exempt'),
  GR: rule(SINCE_LAUNCH, 'exempt'),
  HR: rule(null, null),
  HU: rule({ minDays: 15 }, 'exempt'),
  IE: rule(null, null),
  IT: rule(SINCE_LAUNCH, 'exempt'),
  LT: rule(SINCE_LAUNCH, 'exempt'),
  LU: rule(SINCE_LAUNCH, null),
  LV: rule({ minDays: 7 }, 'exempt'),
  MT: rule(SINCE_LAUNCH, 'last-price'),
  NL: rule(SINCE_LAUNCH, 'last-price'),
  PL: rule(SINCE_LAUNCH, 'last-price', false),
  PT: rule(null, { days: 15 }),
  RO: rule(SINCE_LAUNCH, { days: 10 }),
  SE: rule(null, 'exempt'),
  SI: rule(SINCE_LAUNCH, 'last-price'),
  SK: rule(SINCE_LAUNCH, 'exempt'),
};

for (const r of Object.values(countryRules)) {
  Object.freeze(r.newProduct);
  Object.freeze(r.perishable);
  Object.freeze(r);
}
Object.freeze(countryRules);

// Without a country only the Directive's general rule applies.
const GENERAL_RULE = Object.freeze(rule(null, null, false));

function rulesFor(country) {
  if (country === undefined) return GENERAL_RULE;
  if (!Object.hasOwn(countryRules, country)) {
    throw new RangeError(`Unsupported country ${JSON.stringify(country)}. Use an EU Member State code such as "DE".`);
  }
  return countryRules[country];
}

module.exports = { countryRules, rulesFor };

# omnibus-price

Calculate the "lowest price in the last 30 days" that EU shops must show next to a discount. Works with any shop system. No dependencies.

[![CI](https://github.com/dev-tools-In/omnibus-price/actions/workflows/ci.yml/badge.svg)](https://github.com/dev-tools-In/omnibus-price/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/omnibus-price)](https://www.npmjs.com/package/omnibus-price)

[Source on GitHub](https://github.com/dev-tools-In/omnibus-price) · [Report an issue](https://github.com/dev-tools-In/omnibus-price/issues)

## The problem

The EU Omnibus Directive says a discount must be measured against the lowest price in the 30 days **before the reduction started**. A common mistake is to take the lowest price of the last 30 days counted from today:

| Price | From |
| --- | --- |
| 100.00 | 1 January |
| 80.00 (sale) | 1 June |

On 5 June, "lowest of the last 30 days" gives 80.00, the sale price itself. The correct answer is 100.00.

## Install

```sh
npm install omnibus-price
```

## Use

Prices are integers in minor units: `1999` means 19.99.

```js
import { priorPrice } from 'omnibus-price';

const result = priorPrice({
  history: [
    { from: '2026-01-01', price: 10000 },
    { from: '2026-06-01', price: 8000 },
  ],
  at: '2026-06-05', // default: now
  country: 'DE',
  timeZone: 'Europe/Berlin',
});

result.status;     // 'ok'
result.priorPrice; // 10000
result.discount;   // { amount: 2000, percent: 20 }
result.canClaim;   // true
```

`require('omnibus-price')` works too.

Show a discount only when `canClaim` is true:

```js
if (result.canClaim) {
  show(`-${result.discount.percent}%, lowest price in the 30 days before: ${format(result.priorPrice)}`);
}
```

### Check a price before you publish it

```js
priorPrice({ history, price: 7500, at: '2026-11-27', country: 'FR' });
```

## Options

| Option | Meaning |
| --- | --- |
| `history` | Every price customers could see: `{ from, price }`, in any order. Include sale prices. Use `price: null` from the moment the product was not for sale. |
| `at` | The moment you show the price. Default: now. Later entries are ignored. |
| `price` | A planned price that would apply from `at`. |
| `reducedAt` | When the sale began. Default: when the current price began. Pass it when a sale goes down in steps. |
| `onSaleSince` | When you first offered the product. Needed for products on sale for under 30 days. |
| `country` | The customer's country, such as `"DE"`. Greece is `"GR"`. Without it, only the general EU rule applies. |
| `perishable` | `true` for goods the country treats as perishable. |
| `currency`, `channel` | Which prices to use when entries have a `currency` or `channel`. Mixing them is an error. |
| `timeZone` | The shop's time zone. Default: `"UTC"`. |

Dates can be a `Date`, a timestamp in milliseconds, `"2026-06-01"` (midnight in `timeZone`) or `"2026-06-01T10:00:00Z"`.

Add `voided: true` to an entry that customers never saw, such as a typo that was undone.

## Result

| `status` | Meaning |
| --- | --- |
| `ok` | `priorPrice` is known. Check `canClaim` before you announce a discount. |
| `no-reduction` | There is no current reduction. For example, the price went up, or rose again during the sale. |
| `exempt` | The country exempts perishable goods from this rule. |
| `unknown` | The history cannot prove the answer. `priorPrice` is `null`. |

`reason` says why. The [type definitions](https://github.com/dev-tools-In/omnibus-price/blob/main/index.d.ts) list every reason and field.

An `unknown` result usually means that the history starts less than 30 days before the reduction. If the product is new, pass `onSaleSince`. `lowestKnown` holds the lowest price found so far, but do not show it as the prior price.

## What it handles

- Sales longer than 30 days: the prior price stays the same.
- An earlier promotion inside the 30 days: it counts.
- The same price saved twice: it does not start a new reduction.
- Sales that go down in steps: the price before the first step is kept, except in Poland and Spain, where each step counts as new.
- Time off sale: it does not count towards the 30 days.
- Clock changes: 30 days are calendar days in your time zone.

## National rules

`countryRules` holds the choices each Member State made for new products, perishable goods and step-by-step reductions:

```js
import { countryRules } from 'omnibus-price';

countryRules.PL; // { progressive: false, newProduct: { minDays: 0 }, perishable: 'last-price' }
```

The data comes from the [European Commission's report of 11 September 2024](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52024DC0258R(01)). Slovakia's rules for new and perishable goods come from its [Ministry of Economy](https://www.mhsr.sk/obchod/ochrana-spotrebitela/najcastejsie-otazky/najcastejsie-otazky-obchodnikov/oznamenie-o-znizeni-ceny-7-zakona-o-ochrane-spotrebitela). Laws may have changed since then. If you find a change, [open an issue](https://github.com/dev-tools-In/omnibus-price/issues) with a link to the official text.

## Limits

This is a calculation tool, not legal advice.

- It does not store prices. Record every price change from now on: the answer is only as good as your history.
- It does not decide whether an offer falls under the rule. Loyalty schemes, personal discounts and offers such as "3 for 2" can be outside it.
- Countries define "perishable" differently, and some also require a label. Check the national text before you set `perishable`.
- For new products in Spain it returns `unknown`, because the law gives no clear period.
- It covers the 27 EU countries, not Iceland, Liechtenstein, Norway, Switzerland or the UK.

See [docs/design.md](https://github.com/dev-tools-In/omnibus-price/blob/main/docs/design.md) for the method and legal sources.

## Support

[Sponsor this project on GitHub](https://github.com/sponsors/vjymisal0) or [buy me a coffee](https://buymeacoffee.com/vjymisal0).

## License

MIT

# Design

## Problem

EU shops that announce a price reduction must show the "prior price": the lowest price they applied in at least the 30 days **before the reduction started** (Article 6a of Directive 98/6/EC). Shop software often takes the lowest price of the last 30 days counted from today, which includes the sale price itself.

## Goals

- Price history in; prior price, true discount and reason out.
- Framework neutral, no dependencies, no I/O.
- Say `unknown` when the history cannot prove the answer. Never guess.
- National exceptions only where an official source states them.

## Non-goals

Storing price history, rendering labels, fetching prices, and deciding whether an offer falls under the law at all (loyalty schemes, personal discounts, "3 for 2" offers).

## Calculation

1. Keep the entries of one currency and one channel. More than one without a choice is an error.
2. Drop voided entries and later entries, sort by time, and merge repeated saves of the same price.
3. Find when the reduction started: the caller's `reducedAt`, or else the start of the current price.
4. If the price went down again during the sale, count from the first reduction where the country allows it (Article 6a(5)). Elsewhere count from the latest step.
5. Walk back from that moment over 30 calendar days in the shop's time zone and take the lowest price that applied, including the price already in force when the period began.
6. Time when the product was not for sale does not count towards the 30 days, so the period reaches further back (Commission guidance, section 4.2).

## Approaches considered

- **Lowest of the last 30 days from today.** Simple and wrong: from the first day it returns the sale price.
- **Require an explicit sale start date.** Correct, but shops often do not record one. The start is therefore worked out from the history when it is missing.
- **Return a best guess with a warning.** Rejected: a wrong reference price looks correct on the page. `unknown` does not.

## Sources

- Directive 98/6/EC, Article 6a, added by Directive (EU) 2019/2161.
- Commission guidance 2021/C 526/02.
- Court of Justice, case C-330/23 (Aldi Süd), 26 September 2024: the announced discount must be calculated from the prior price.
- Commission report COM(2024) 258 final/2, 11 September 2024, for the choices each Member State made.
- National texts read directly: Germany (PAngV § 11), Poland (Act of 9 May 2014, Article 4), Spain (Ley 7/1996, Article 20). For Slovakia, the Ministry of Economy's guidance on § 7 of Act 108/2024.

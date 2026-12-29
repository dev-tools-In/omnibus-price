# Changelog

## 0.1.1

- Fixed dates whose midnight is skipped by a clock change, such as 29 March 2026 in the Azores. They started an hour early, on the day before, which could set the wrong prior price.

## 0.1.0

- Initial release: `priorPrice()` calculates the EU prior price and the true discount from a price history, and `countryRules` lists the national options of all 27 Member States.

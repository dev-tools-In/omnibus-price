/** A Date, a timestamp in milliseconds, "2026-06-01" (midnight in `timeZone`) or "2026-06-01T10:00:00Z". */
export type DateInput = Date | number | string;

export type CountryCode =
  | 'AT' | 'BE' | 'BG' | 'CY' | 'CZ' | 'DE' | 'DK' | 'EE' | 'ES' | 'FI' | 'FR' | 'GR' | 'HR' | 'HU'
  | 'IE' | 'IT' | 'LT' | 'LU' | 'LV' | 'MT' | 'NL' | 'PL' | 'PT' | 'RO' | 'SE' | 'SI' | 'SK';

export interface PriceEntry {
  /** When customers could first see this price. */
  readonly from: DateInput;
  /** Price in minor units (1999 for 19.99), or null when the product was not for sale. */
  readonly price: number | null;
  readonly currency?: string;
  /** Shop, region or sales channel this price belongs to. */
  readonly channel?: string;
  /** True for a price that customers never saw, such as a typo that was undone. */
  readonly voided?: boolean;
}

export interface PriorPriceOptions {
  readonly history: readonly PriceEntry[];
  /** The moment you show the price. Default: now. */
  readonly at?: DateInput;
  /** A planned price that would apply from `at`. Default: the price in the history. */
  readonly price?: number;
  /** When the sale began. Default: when the current price began. Needed for step-by-step reductions. */
  readonly reducedAt?: DateInput;
  /** When you first offered the product. Needed for products on sale for under 30 days. */
  readonly onSaleSince?: DateInput;
  /** Country of the customer. Default: the Directive's general rule, with no national options. */
  readonly country?: CountryCode;
  /** True for goods the country treats as perishable. */
  readonly perishable?: boolean;
  /** Required when the history has more than one currency. */
  readonly currency?: string;
  /** Required when the history has more than one channel. */
  readonly channel?: string;
  /** IANA time zone of the shop, such as "Europe/Berlin". Default: "UTC". */
  readonly timeZone?: string;
}

export type Reason =
  | 'price-not-below-prior'
  | 'price-already-applied'
  | 'price-went-up'
  | 'reduction-interrupted'
  | 'not-for-sale'
  | 'no-earlier-price'
  | 'perishable'
  | 'history-incomplete'
  | 'offered-under-30-days'
  | 'new-product-too-recent'
  | 'new-product-no-national-rule'
  | 'national-rule-not-confirmed';

export interface PriorPriceResult {
  /** "ok" is the only status with a prior price. */
  readonly status: 'ok' | 'no-reduction' | 'exempt' | 'unknown';
  readonly reason: Reason | null;
  /** The price shown at `at`, in minor units. */
  readonly price: number | null;
  /** The price to show next to the reduced price, in minor units. */
  readonly priorPrice: number | null;
  /** True when the price is below the prior price, so a discount can be announced. */
  readonly canClaim: boolean;
  /** Discount from the prior price. `percent` is a whole number, rounded down. */
  readonly discount: { readonly amount: number; readonly percent: number } | null;
  /** Start of the reduction the 30 days are counted back from (ISO 8601). */
  readonly reducedAt: string | null;
  /** True when `reducedAt` was worked out from the history. */
  readonly reducedAtInferred: boolean;
  /** True when a step-by-step reduction kept the prior price from before its first step. */
  readonly progressive: boolean;
  /** Start of the period that was checked (ISO 8601). */
  readonly windowStart: string | null;
  /** With status "unknown": the lowest price found in the incomplete history. Do not show it as the prior price. */
  readonly lowestKnown: number | null;
}

export interface CountryRule {
  /** The prior price may stay fixed while a sale goes down step by step. */
  readonly progressive: boolean;
  /** Minimum days on sale before a new product can use its lowest price since launch. null: option not adopted. undefined: not confirmed. */
  readonly newProduct: { readonly minDays: number } | null | undefined;
  /** Rule for perishable goods. null: the general rule applies. */
  readonly perishable: 'exempt' | 'last-price' | { readonly days: number } | null;
}

/** Calculate the prior price that EU law requires next to a price reduction. */
export function priorPrice(options: PriorPriceOptions): PriorPriceResult;

/** National options of the 27 Member States under Article 6a(3) to (5) of Directive 98/6/EC. */
export const countryRules: Readonly<Record<CountryCode, CountryRule>>;

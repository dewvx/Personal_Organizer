const thbFormatter = new Intl.NumberFormat('th-TH', {
  style: 'currency',
  currency: 'THB',
  maximumFractionDigits: 2,
});

/** Format a numeric amount in Thai Baht currency (`th-TH`). */
export function formatBaht(value: number): string {
  return thbFormatter.format(value);
}

/** Return the UTC `YYYY-MM-DD` date string for a `Date` instance. */
export function toIsoDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

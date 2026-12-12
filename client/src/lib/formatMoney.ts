export function formatMoney(
  amountInSmallestUnit: number,
  currency: 'INR' | 'USD' = 'INR'
): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountInSmallestUnit / 100);
}

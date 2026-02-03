/**
 * Money/Currency Utilities
 */

/**
 * Parse a currency string to a number
 */
export function parseCurrency(value: string | null): number | null {
  if (!value) return null;
  
  // Remove currency symbols, commas, and whitespace
  const cleaned = value.replace(/[$€£¥,\s]/g, '');
  
  // Handle parentheses for negative numbers
  const isNegative = cleaned.startsWith('(') && cleaned.endsWith(')');
  const normalized = isNegative ? cleaned.slice(1, -1) : cleaned;
  
  const num = parseFloat(normalized);
  
  if (isNaN(num)) return null;
  
  return isNegative ? -num : num;
}

/**
 * Format a number as currency
 */
export function formatCurrency(
  amount: number | null,
  options: { currency?: string; locale?: string; compact?: boolean } = {}
): string {
  if (amount === null) return '';
  
  const { currency = 'USD', locale = 'en-US', compact = false } = options;
  
  const formatOptions: Intl.NumberFormatOptions = {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: compact && Math.abs(amount) >= 1000 ? 0 : 2,
  };
  
  if (compact && Math.abs(amount) >= 1000000) {
    return (
      new Intl.NumberFormat(locale, {
        ...formatOptions,
        notation: 'compact',
        compactDisplay: 'short',
      }).format(amount)
    );
  }
  
  return new Intl.NumberFormat(locale, formatOptions).format(amount);
}

/**
 * Round to specified decimal places
 */
export function roundMoney(amount: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(amount * factor) / factor;
}

/**
 * Calculate percentage
 */
export function percentage(part: number, total: number, decimals = 2): number {
  if (total === 0) return 0;
  return roundMoney((part / total) * 100, decimals);
}

/**
 * Date Utilities
 */

/**
 * Parse a date string with various formats
 */
export function parseDate(value: string, format?: string): Date | null {
  if (!value) return null;
  
  // Try ISO format first
  const isoDate = new Date(value);
  if (!isNaN(isoDate.getTime())) {
    return isoDate;
  }
  
  // Common date patterns
  const patterns: Array<{ regex: RegExp; parse: (m: RegExpMatchArray) => Date }> = [
    // MM/DD/YYYY
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
      parse: (m) => new Date(parseInt(m[3]!), parseInt(m[1]!) - 1, parseInt(m[2]!)),
    },
    // YYYY-MM-DD
    {
      regex: /^(\d{4})-(\d{1,2})-(\d{1,2})$/,
      parse: (m) => new Date(parseInt(m[1]!), parseInt(m[2]!) - 1, parseInt(m[3]!)),
    },
    // Month DD, YYYY
    {
      regex: /^(\w+)\s+(\d{1,2}),?\s+(\d{4})$/i,
      parse: (m) => new Date(`${m[1]} ${m[2]}, ${m[3]}`),
    },
    // DD Month YYYY
    {
      regex: /^(\d{1,2})\s+(\w+)\s+(\d{4})$/i,
      parse: (m) => new Date(`${m[2]} ${m[1]}, ${m[3]}`),
    },
  ];
  
  for (const { regex, parse } of patterns) {
    const match = value.match(regex);
    if (match) {
      const date = parse(match);
      if (!isNaN(date.getTime())) {
        return date;
      }
    }
  }
  
  return null;
}

/**
 * Format a date for display
 */
export function formatDate(date: Date | null, format = 'short'): string {
  if (!date) return '';
  
  const options: Intl.DateTimeFormatOptions =
    format === 'long'
      ? { year: 'numeric', month: 'long', day: 'numeric' }
      : { year: 'numeric', month: 'short', day: 'numeric' };
  
  return date.toLocaleDateString('en-US', options);
}

/**
 * Get fiscal year from a date
 */
export function getFiscalYear(date: Date, fiscalYearStartMonth = 10): number {
  const month = date.getMonth() + 1; // getMonth is 0-indexed
  const year = date.getFullYear();
  
  // If we're past the fiscal year start month, we're in the next fiscal year
  return month >= fiscalYearStartMonth ? year + 1 : year;
}

/**
 * Calculate days between two dates
 */
export function daysBetween(date1: Date, date2: Date): number {
  const oneDay = 24 * 60 * 60 * 1000; // hours * minutes * seconds * milliseconds
  const diff = Math.abs(date2.getTime() - date1.getTime());
  return Math.round(diff / oneDay);
}

/**
 * Application Constants
 */

// Default rate limits
export const DEFAULT_RATE_LIMIT = {
  requests: 10,
  perSeconds: 60,
} as const;

// Crawl defaults
export const CRAWL_DEFAULTS = {
  maxPages: 100,
  timeout: 30000, // 30 seconds
  retryAttempts: 3,
  retryDelay: 1000, // 1 second
} as const;

// Entity resolution thresholds
export const ENTITY_RESOLUTION = {
  autoMergeThreshold: 0.95,
  reviewThreshold: 0.70,
  nameWeight: 0.5,
  addressWeight: 0.3,
  employerWeight: 0.2,
} as const;

// Anomaly detection defaults
export const ANOMALY_DETECTION = {
  contractAfterDonation: {
    suspiciousWindowDays: 180,
    highAlertWindowDays: 90,
    criticalWindowDays: 30,
  },
  donorContractorMatch: {
    minContractAmount: 10000,
    minDonationAmount: 100,
  },
} as const;

// Pagination defaults
export const PAGINATION = {
  defaultPageSize: 50,
  maxPageSize: 100,
} as const;

// Date format defaults
export const DATE_FORMATS = {
  display: 'MMM d, yyyy',
  displayWithTime: 'MMM d, yyyy h:mm a',
  iso: 'yyyy-MM-dd',
  isoWithTime: "yyyy-MM-dd'T'HH:mm:ss",
} as const;

// Region type hierarchy
export const REGION_HIERARCHY = [
  'country',
  'state',
  'province',
  'county',
  'city',
  'district',
  'township',
] as const;

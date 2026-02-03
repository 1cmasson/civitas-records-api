/**
 * Retry Utilities
 */

export interface RetryOptions {
  attempts?: number;
  delay?: number;
  backoff?: 'linear' | 'exponential';
  maxDelay?: number;
  onRetry?: (error: Error, attempt: number) => void;
}

const defaultOptions: Required<Omit<RetryOptions, 'onRetry'>> = {
  attempts: 3,
  delay: 1000,
  backoff: 'exponential',
  maxDelay: 30000,
};

/**
 * Retry an async function with configurable backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...defaultOptions, ...options };
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= opts.attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      if (attempt === opts.attempts) {
        throw lastError;
      }
      
      options.onRetry?.(lastError, attempt);
      
      const delay = calculateDelay(attempt, opts);
      await sleep(delay);
    }
  }
  
  throw lastError;
}

function calculateDelay(attempt: number, opts: Required<Omit<RetryOptions, 'onRetry'>>): number {
  let delay: number;
  
  if (opts.backoff === 'exponential') {
    delay = opts.delay * Math.pow(2, attempt - 1);
  } else {
    delay = opts.delay * attempt;
  }
  
  return Math.min(delay, opts.maxDelay);
}

/**
 * Sleep for a specified duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

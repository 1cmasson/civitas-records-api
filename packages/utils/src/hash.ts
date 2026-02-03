/**
 * Hash Utilities
 */

import { createHash } from 'crypto';

/**
 * Create a SHA-256 hash of a string
 */
export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Create a content hash for change detection
 */
export function contentHash(content: string | Buffer): string {
  const data = typeof content === 'string' ? content : content.toString('utf-8');
  return sha256(data);
}

/**
 * Create a URL hash for deduplication
 */
export function urlHash(url: string): string {
  // Normalize URL before hashing
  const normalized = normalizeUrl(url);
  return sha256(normalized);
}

/**
 * Normalize a URL for consistent hashing
 */
function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    
    // Sort query parameters
    const params = new URLSearchParams(parsed.search);
    const sortedParams = new URLSearchParams([...params.entries()].sort());
    parsed.search = sortedParams.toString();
    
    // Remove trailing slash
    let normalized = parsed.toString();
    if (normalized.endsWith('/') && parsed.pathname !== '/') {
      normalized = normalized.slice(0, -1);
    }
    
    return normalized.toLowerCase();
  } catch {
    // If URL parsing fails, just lowercase it
    return url.toLowerCase();
  }
}

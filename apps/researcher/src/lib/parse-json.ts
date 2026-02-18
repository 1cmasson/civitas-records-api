/**
 * Robust JSON extraction from LLM responses.
 * Handles markdown fences, trailing text, and other common LLM quirks.
 */

export function extractJSON<T = unknown>(raw: string): T {
  let str = raw.trim();

  // Strip markdown code fences
  if (str.startsWith('```')) {
    str = str.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?\s*```\s*$/, '');
  }

  // Try direct parse first
  try {
    return JSON.parse(str) as T;
  } catch {
    // Fall through to extraction
  }

  // Try to find a JSON array
  const arrayStart = str.indexOf('[');
  const arrayEnd = str.lastIndexOf(']');
  if (arrayStart !== -1 && arrayEnd > arrayStart) {
    try {
      return JSON.parse(str.slice(arrayStart, arrayEnd + 1)) as T;
    } catch {
      // Fall through
    }
  }

  // Try to find a JSON object
  const objStart = str.indexOf('{');
  const objEnd = str.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      return JSON.parse(str.slice(objStart, objEnd + 1)) as T;
    } catch {
      // Fall through
    }
  }

  throw new SyntaxError(`Could not extract valid JSON from LLM response: ${str.slice(0, 200)}`);
}

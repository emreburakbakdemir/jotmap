// Search matches resource *contents*, not just names. Typing a firewall rule
// name surfaces every instance that rule applies to; typing an apt package,
// a supervisor, a port, a network tag, a machine type or an initx pattern
// surfaces whatever carries it. Matching walks the whole resource object, so
// fields added to the backend payload become searchable without changes here.

/** Guards against pathological nesting; real topology payloads are far shallower. */
const MAX_DEPTH = 12;

/**
 * True if any scalar anywhere inside `value` contains `needle`.
 * `needle` must already be lowercased — see {@link normalizeSearch}.
 */
export function deepMatches(value: unknown, needle: string, depth = 0): boolean {
  if (!needle) return true;
  if (value === null || value === undefined) return false;
  if (depth > MAX_DEPTH) return false;

  switch (typeof value) {
    case 'string':
      return value.toLowerCase().includes(needle);
    case 'number':
    case 'boolean':
      return String(value).includes(needle);
    case 'object':
      break;
    default:
      return false;
  }

  if (Array.isArray(value)) {
    return value.some(item => deepMatches(item, needle, depth + 1));
  }
  return Object.values(value as Record<string, unknown>)
    .some(item => deepMatches(item, needle, depth + 1));
}

/**
 * Like {@link deepMatches} but skips the named top-level keys. Used where a
 * resource embeds its children and the caller filters those children itself,
 * so a parent is not kept alive by a child that will be filtered out anyway.
 */
export function deepMatchesExcept(
  value: unknown,
  needle: string,
  skipKeys: string[],
): boolean {
  if (!needle) return true;
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return deepMatches(value, needle);
  }
  return Object.entries(value as Record<string, unknown>)
    .some(([key, item]) => !skipKeys.includes(key) && deepMatches(item, needle));
}

/** Normalizes user input once so callers can pass it straight to the matchers. */
export function normalizeSearch(search: string): string {
  return search.trim().toLowerCase();
}

export interface TextSegment {
  text: string;
  match: boolean;
}

/**
 * Splits `text` into alternating non-matching and matching segments so callers
 * can highlight the parts a search actually hit. Case-insensitive, and returns
 * a single non-matching segment when there is nothing to highlight.
 */
export function splitOnMatch(text: string, needle: string): TextSegment[] {
  if (!needle || !text) return [{ text, match: false }];

  const haystack = text.toLowerCase();
  const segments: TextSegment[] = [];
  let cursor = 0;

  for (;;) {
    const at = haystack.indexOf(needle, cursor);
    if (at === -1) break;
    if (at > cursor) segments.push({ text: text.slice(cursor, at), match: false });
    segments.push({ text: text.slice(at, at + needle.length), match: true });
    cursor = at + needle.length;
  }

  if (segments.length === 0) return [{ text, match: false }];
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}

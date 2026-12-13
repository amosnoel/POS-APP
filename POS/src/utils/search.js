// Lenient text search: accent-insensitive, word-order independent, tolerant of typos.

const DIACRITICS_REGEX = /[\u0300-\u036f]/g;

// Lists are re-filtered on every keystroke, so each string is normalized only once.
const normalizedCache = new Map();

export function normalizeText(str) {
  const key = (str ?? "").toString();
  let value = normalizedCache.get(key);
  if (value === undefined) {
    value = key.normalize("NFD").replace(DIACRITICS_REGEX, "").toLowerCase().trim();
    normalizedCache.set(key, value);
  }
  return value;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;

  const dp = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) dp[j] = j;

  for (let i = 1; i <= al; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= bl; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[bl];
}

const HAS_DIGIT_REGEX = /\d/;

function tokenMatchesWord(token, word) {
  if (!token || !word) return false;
  // Word contains the typed token as a substring (e.g. "iph" -> "iphone").
  if (word.includes(token)) return true;

  // Model numbers, storage sizes, IMEIs, etc: a one-digit difference is a
  // different product, not a typo, so digits must match exactly.
  if (HAS_DIGIT_REGEX.test(token) || HAS_DIGIT_REGEX.test(word)) return false;

  // Plain words only: tolerate spelling typos, but require both words to be
  // long enough that a small edit distance is still meaningfully similar.
  if (token.length < 4 || word.length < 4) return false;
  const maxDistance = token.length <= 6 ? 1 : 2;
  return levenshtein(token, word) <= maxDistance;
}

// True if every word in `query` approximately matches some word in `text`,
// regardless of word order, accents, or minor typos.
export function matchesSearch(text, query) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return true;

  const normalizedText = normalizeText(text);
  if (!normalizedText) return false;

  if (normalizedText.includes(normalizedQuery)) return true;

  const words = normalizedText.split(/\s+/).filter(Boolean);
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  return tokens.every((token) => words.some((word) => tokenMatchesWord(token, word)));
}

// True if the query approximately matches any of the given fields.
export function matchesAny(query, ...fields) {
  return fields.some((field) => matchesSearch(field, query));
}

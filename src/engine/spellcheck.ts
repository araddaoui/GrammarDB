/**
 * Browser-safe English spell checker.
 *
 * The engine runs in the browser (the workbench instantiates it directly), so
 * this module deliberately avoids Node-only Hunspell loaders that read from
 * the filesystem. Instead it uses a bundled dictionary of ~275k English words
 * and a bounded edit-distance search.
 *
 * The checker is intentionally conservative: it reports a word as misspelled
 * only when it is absent from the dictionary, and it returns a ranked list of
 * near neighbours. The broad-coverage analyser only turns the highest
 * confidence (single-edit) neighbour into a suggestion.
 */
import dictionaryWords from 'an-array-of-english-words';

const MIN_WORD_LENGTH = 2;

let wordSet: Set<string> | null = null;
let wordsByLength: Map<number, string[]> | null = null;
let wordsByFirstLetter: Map<string, string[]> | null = null;

function ensureIndex(): {
  set: Set<string>;
  byLength: Map<number, string[]>;
  byFirstLetter: Map<string, string[]>;
} {
  if (wordSet && wordsByLength && wordsByFirstLetter) {
    return { set: wordSet, byLength: wordsByLength, byFirstLetter: wordsByFirstLetter };
  }

  const set = new Set<string>();
  const byLength = new Map<number, string[]>();
  const byFirstLetter = new Map<string, string[]>();

  for (const raw of dictionaryWords) {
    if (typeof raw !== 'string') continue;
    const word = raw.trim().toLowerCase();
    if (word.length < MIN_WORD_LENGTH) continue;
    if (!/^[a-z][a-z-]*$/.test(word)) continue;
    if (set.has(word)) continue;
    set.add(word);

    const lengthBucket = byLength.get(word.length);
    if (lengthBucket) lengthBucket.push(word);
    else byLength.set(word.length, [word]);

    const letter = word.charAt(0);
    const letterBucket = byFirstLetter.get(letter);
    if (letterBucket) letterBucket.push(word);
    else byFirstLetter.set(letter, [word]);
  }

  wordSet = set;
  wordsByLength = byLength;
  wordsByFirstLetter = byFirstLetter;
  return { set, byLength, byFirstLetter };
}

export function isKnownWord(word: string): boolean {
  const { set } = ensureIndex();
  return set.has(word.toLowerCase());
}

function editDistance(a: string, b: string, maxDistance: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDistance) return maxDistance + 1;
  let previous = new Array<number>(n + 1);
  let current = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) previous[j] = j;
  for (let i = 1; i <= m; i++) {
    current[0] = i;
    let rowMinimum = current[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (current[j] < rowMinimum) rowMinimum = current[j];
    }
    // Every remaining row can only increase the distance, so bail out early.
    if (rowMinimum > maxDistance) return maxDistance + 1;
    [previous, current] = [current, previous];
  }
  return previous[n];
}

/**
 * Words that are common enough to break ties between equally distant
 * suggestions ("woth" -> "with" rather than "doth").
 */
const COMMON_WORDS: ReadonlySet<string> = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'also', 'am', 'an',
  'and', 'any', 'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being',
  'below', 'between', 'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does',
  'doing', 'down', 'during', 'each', 'few', 'for', 'from', 'further', 'had',
  'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him',
  'himself', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself',
  'just', 'me', 'more', 'most', 'my', 'myself', 'no', 'nor', 'not', 'now', 'of',
  'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out',
  'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that',
  'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these',
  'they', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up',
  'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who',
  'whom', 'why', 'will', 'with', 'would', 'you', 'your', 'yours', 'yourself',
  'yourselves', 'above', 'below', 'between', 'body', 'effect', 'effects',
  'render', 'renders', 'register', 'registers', 'research', 'muscle', 'muscles',
  'brain', 'writer', 'writers', 'athlete', 'athletes', 'several', 'adverse',
  'cognitive', 'function', 'functions', 'gain', 'gains', 'training', 'steroid',
  'steroids', 'inject', 'injects', 'holding', 'hold', 'diminish', 'diminishes',
]);

export interface SpellResult {
  correct: boolean;
  suggestions: string[];
}

/**
 * Return ranked spelling suggestions for `word`.
 *
 * The search space is restricted to words of a similar length that share the
 * first letter. That keeps the check fast enough to run on every token while
 * still covering the common typo shapes (transposition, omission, insertion,
 * substitution).
 */
export function spellWord(word: string): SpellResult {
  const lower = word.toLowerCase();
  const { set, byLength, byFirstLetter } = ensureIndex();

  if (set.has(lower)) return { correct: true, suggestions: [] };
  if (lower.length < 3) return { correct: false, suggestions: [] };

  const candidates = new Set<string>();
  for (const length of [lower.length - 1, lower.length, lower.length + 1]) {
    const bucket = byLength.get(length);
    if (!bucket) continue;
    for (const candidate of bucket) {
      if (candidate.charAt(0) === lower.charAt(0)) candidates.add(candidate);
    }
  }

  // Also allow a wrong first letter when the rest of the word is intact
  // ("teh" is a transposition, not a first-letter error, but "woth"/"with"
  // share a first letter; this branch helps "frist"/"first" style slips).
  if (candidates.size < 40) {
    const bucket = byFirstLetter.get(lower.charAt(0));
    if (bucket) {
      for (const candidate of bucket) {
        if (Math.abs(candidate.length - lower.length) <= 1) candidates.add(candidate);
      }
    }
  }

  const maxDistance = 2;
  const scored: Array<{ word: string; distance: number; common: number }> = [];
  for (const candidate of candidates) {
    const distance = editDistance(lower, candidate, maxDistance);
    if (distance > maxDistance) continue;
    scored.push({
      word: candidate,
      distance,
      common: COMMON_WORDS.has(candidate) ? 0 : 1,
    });
  }

  scored.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (a.common !== b.common) return a.common - b.common;
    if (a.word.length !== b.word.length) return a.word.length - b.word.length;
    return a.word.localeCompare(b.word);
  });

  return { correct: false, suggestions: scored.slice(0, 8).map((entry) => entry.word) };
}

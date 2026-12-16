import { TextHunk } from './types';

type DiffOp =
  | { type: 'equal'; char: string }
  | { type: 'delete'; char: string }
  | { type: 'insert'; char: string };

/** A token used for word-level alignment. Punctuation is kept as single characters. */
interface Token {
  text: string;
  start: number;
  end: number;
}

type AlignOp =
  | { type: 'equal'; a: Token; b: Token }
  | { type: 'sub'; a: Token; b: Token }
  | { type: 'del'; a: Token }
  | { type: 'ins'; b: Token };

/**
 * Minimal character diff using Myers' O((N+M)D) shortest-edit-script algorithm.
 * Returns operations in input-to-output order. Deterministic tie-breaking keeps
 * repeated words and whitespace stable across runs.
 */
function myersDiff(a: string, b: string): DiffOp[] {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];

  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
        x = v[offset + k + 1];
      } else {
        x = v[offset + k - 1] + 1;
      }
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        return backtrackMyers(trace, a, b, offset);
      }
    }
  }

  // Unreachable: d === max always reaches the end.
  return [];
}

function backtrackMyers(
  trace: Int32Array[],
  a: string,
  b: string,
  offset: number
): DiffOp[] {
  let x = a.length;
  let y = b.length;
  const reversed: DiffOp[] = [];

  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d];
    const k = x - y;
    let prevK: number;
    if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
      prevK = k + 1;
    } else {
      prevK = k - 1;
    }
    const prevX = v[offset + prevK];
    const prevY = prevX - prevK;

    while (x > prevX && y > prevY) {
      reversed.push({ type: 'equal', char: a[x - 1] });
      x--;
      y--;
    }

    if (d === 0) break;

    if (x === prevX) {
      // Insertion of b[y - 1].
      reversed.push({ type: 'insert', char: b[y - 1] });
      y--;
    } else {
      // Deletion of a[x - 1].
      reversed.push({ type: 'delete', char: a[x - 1] });
      x--;
    }
  }

  return reversed.reverse();
}

/**
 * Character diff of two short strings (normally two single tokens), returned
 * as hunks in coordinates local to `a`. Contiguous deletes/inserts are merged.
 */
function charHunks(a: string, b: string): TextHunk[] {
  if (a === b) return [];
  const hunks: TextHunk[] = [];
  let index = 0;
  let pending: TextHunk | null = null;

  const flush = () => {
    if (pending) {
      hunks.push(pending);
      pending = null;
    }
  };

  for (const op of myersDiff(a, b)) {
    if (op.type === 'equal') {
      flush();
      index++;
    } else if (op.type === 'delete') {
      if (!pending) pending = { start: index, end: index, replacement: '' };
      index++;
      pending.end = index;
    } else {
      if (!pending) pending = { start: index, end: index, replacement: '' };
      pending.replacement += op.char;
    }
  }
  flush();
  return hunks;
}

const TOKEN_RE = /[\p{L}\p{N}\p{M}_'’]+|\s+|[^\s]/gu;

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(text)) !== null) {
    tokens.push({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return tokens;
}

/**
 * Word/token-level Levenshtein alignment. Aligning whole words (rather than
 * single characters across the whole text) stops the diff from matching one
 * letter inside a deleted phrase to a letter in the next word, and keeps
 * separate edits in adjacent words as separate hunks.
 */
function alignTokens(a: Token[], b: Token[]): AlignOp[] {
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  const dp = new Uint32Array((n + 1) * width);

  for (let i = 0; i <= n; i++) dp[i * width] = i;
  for (let j = 0; j <= m; j++) dp[j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const equal = a[i - 1].text === b[j - 1].text;
      const diagonal = dp[(i - 1) * width + (j - 1)] + (equal ? 0 : 1);
      const deletion = dp[(i - 1) * width + j] + 1;
      const insertion = dp[i * width + (j - 1)] + 1;
      dp[i * width + j] = Math.min(diagonal, deletion, insertion);
    }
  }

  const ops: AlignOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      a[i - 1].text === b[j - 1].text &&
      dp[i * width + j] === dp[(i - 1) * width + (j - 1)]
    ) {
      ops.push({ type: 'equal', a: a[i - 1], b: b[j - 1] });
      i--;
      j--;
      continue;
    }
    // On ties between substituting a token and dropping one side, drop the
    // trailing surplus token first. This pairs the first changed words with
    // each other ("with a" -> "to" becomes with->to plus deleting "a")
    // instead of pairing later words and swallowing earlier ones.
    if (i > 0 && dp[i * width + j] === dp[(i - 1) * width + j] + 1) {
      ops.push({ type: 'del', a: a[i - 1] });
      i--;
      continue;
    }
    if (j > 0 && dp[i * width + j] === dp[i * width + (j - 1)] + 1) {
      ops.push({ type: 'ins', b: b[j - 1] });
      j--;
      continue;
    }
    ops.push({ type: 'sub', a: a[i - 1], b: b[j - 1] });
    i--;
    j--;
  }
  return ops.reverse();
}

const WORD_CHAR = /[\p{L}\p{N}_'’]/u;
const WHITESPACE = /^\s*$/;

/**
 * Merge raw edit hunks that describe a single edit region:
 *  - adjacent pure deletions join into one deletion region (e.g. a deleted
 *    word plus its boundary space);
 *  - insertions at the same input position concatenate;
 *  - an insertion directly next to a deletion at the same boundary becomes a
 *    single replacement (e.g. "It is" -> "It's").
 */
function mergeRawHunks(raw: TextHunk[]): TextHunk[] {
  const out: TextHunk[] = [];
  for (const hunk of raw) {
    const prev = out[out.length - 1];
    if (prev) {
      if (prev.replacement === '' && hunk.replacement === '' && prev.end === hunk.start) {
        prev.end = hunk.end;
        continue;
      }
      if (prev.start === prev.end && hunk.start === hunk.end && prev.start === hunk.start) {
        prev.replacement += hunk.replacement;
        continue;
      }
      if (prev.start === prev.end && prev.start === hunk.start && hunk.end > hunk.start) {
        // Insertion at the start of a following edit region.
        out[out.length - 1] = {
          start: prev.start,
          end: hunk.end,
          replacement: prev.replacement + hunk.replacement,
        };
        continue;
      }
      if (
        prev.replacement === '' &&
        prev.start < prev.end &&
        hunk.start === hunk.end &&
        hunk.start === prev.end
      ) {
        // Insertion immediately after a deleted region.
        prev.replacement += hunk.replacement;
        continue;
      }
    }
    out.push({ ...hunk });
  }
  return out;
}

/**
 * Character diffing can split a single word replacement into several hunks when
 * the old and new words share an internal character (for example .com -> .org).
 * Bridge those hunks when the unchanged text between them is only word
 * characters, so one edited word counts as one edit region. Whitespace and
 * punctuation are never bridged, keeping separate edits separate.
 */
function coalesceWordInternalHunks(input: string, hunks: TextHunk[]): TextHunk[] {
  const merged: TextHunk[] = [];
  for (const hunk of hunks) {
    const previous = merged[merged.length - 1];
    if (previous) {
      const bridge = input.slice(previous.end, hunk.start);
      if (
        bridge.length > 0 &&
        previous.end <= hunk.start &&
        [...bridge].every((ch) => WORD_CHAR.test(ch))
      ) {
        previous.end = hunk.end;
        previous.replacement += bridge + hunk.replacement;
        continue;
      }
    }
    merged.push({ ...hunk });
  }
  return merged;
}

/**
 * Convert an input/output pair into minimal edit hunks in input coordinates.
 * Adjacent deletions/insertions are merged into one replacement; an insertion
 * has start === end. Alignment is word/token based with character-level
 * refinement inside replaced tokens.
 */
export function computeTextHunks(input: string, output: string): TextHunk[] {
  if (input === output) return [];

  const tokensA = tokenize(input);
  const tokensB = tokenize(output);
  const ops = alignTokens(tokensA, tokensB);

  const raw: TextHunk[] = [];
  let inputPos = 0;

  for (const op of ops) {
    if (op.type === 'equal') {
      inputPos = op.a.end;
    } else if (op.type === 'sub') {
      for (const local of charHunks(op.a.text, op.b.text)) {
        raw.push({
          start: op.a.start + local.start,
          end: op.a.start + local.end,
          replacement: local.replacement,
        });
      }
      inputPos = op.a.end;
    } else if (op.type === 'del') {
      raw.push({ start: op.a.start, end: op.a.end, replacement: '' });
      inputPos = op.a.end;
    } else {
      raw.push({ start: inputPos, end: inputPos, replacement: op.b.text });
    }
  }

  return coalesceWordInternalHunks(input, mergeRawHunks(raw));
}

/** Apply diff hunks to an input string. Exposed for tests and diagnostics. */
export function applyHunks(input: string, hunks: TextHunk[]): string {
  let out = '';
  let cursor = 0;
  for (const hunk of hunks) {
    if (hunk.start < cursor || hunk.end < hunk.start) {
      throw new Error('Hunks must be sorted, non-overlapping, and within input bounds.');
    }
    out += input.slice(cursor, hunk.start) + hunk.replacement;
    cursor = hunk.end;
  }
  return out + input.slice(cursor);
}

export function isWhitespaceOnly(text: string): boolean {
  return WHITESPACE.test(text);
}

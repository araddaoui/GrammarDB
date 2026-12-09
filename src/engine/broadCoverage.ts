/**
 * Broad-coverage analyser.
 *
 * The deterministic regex pack handles known, narrow patterns. This module adds
 * a general layer on top of a POS/morphology tagger so whole error families are
 * covered without one regex per sentence:
 *
 *   - spelling (bundled English dictionary + a curated typo table)
 *   - subject-verb agreement (including coordinated and long-distance subjects)
 *   - quantifier / count-noun number
 *   - mass-noun false plurals
 *   - possessive noun compounds
 *   - adjective -> adverb before another adjective
 *   - plural antecedent -> possessive pronoun
 *   - coordinated verb form (holding ... and inject)
 *   - lexical collocations
 *
 * The analyser is deliberately conservative: high-confidence structural edits
 * can auto-apply; ambiguous or meaning-sensitive edits are suggestions. Every
 * candidate is filtered against protected spans before it leaves this module.
 */
import nlp from 'compromise';
import { CorrectionCandidate, ProtectedSpan } from './types';
import { isRangeOverlappingProtected } from './protectedSpans';
import { spellWord } from './spellcheck';
import {
  BODY_PART_NOUNS,
  COLLOCATION_CORRECTIONS,
  COMMON_TYPOS,
  FLAT_ADVERBS,
  IRREGULAR_PLURALS,
  MANDATIVE_VERBS,
  MASS_NOUN_PLURALS,
  MODALS,
  NON_ADVERBIAL_ADJECTIVES,
  PERSON_NOUNS,
  QUANTIFIER_DETERMINERS,
  RELATIVE_PRONOUNS,
  SINGULAR_LOOKING_PLURALS,
  isMassNoun,
  isProperNounAllowlisted,
} from './lexicon';

interface Term {
  text: string;
  normal: string;
  tags: string[];
  start: number;
  end: number;
  chunk?: string;
  pre?: string;
  post?: string;
}

interface Sentence {
  text: string;
  start: number;
  end: number;
  terms: Term[];
}

interface SubjectInfo {
  number: 'singular' | 'plural' | 'unknown';
  head: Term;
  start: number;
  end: number;
  coordinated: boolean;
}

const COMMON_WORD_PRIORITY = new Set([
  'a',
  'about',
  'above',
  'after',
  'again',
  'all',
  'also',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'because',
  'been',
  'before',
  'being',
  'below',
  'between',
  'both',
  'but',
  'by',
  'can',
  'could',
  'did',
  'do',
  'does',
  'during',
  'each',
  'few',
  'for',
  'from',
  'further',
  'had',
  'has',
  'have',
  'having',
  'he',
  'her',
  'here',
  'hers',
  'herself',
  'him',
  'himself',
  'his',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'itself',
  'just',
  'me',
  'more',
  'most',
  'my',
  'myself',
  'no',
  'nor',
  'not',
  'now',
  'of',
  'off',
  'on',
  'once',
  'only',
  'or',
  'other',
  'our',
  'ours',
  'ourselves',
  'out',
  'over',
  'own',
  'same',
  'she',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'theirs',
  'them',
  'themselves',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'under',
  'until',
  'up',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'whom',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
]);

function hasTag(term: Term, tag: string): boolean {
  return term.tags.includes(tag);
}

function isNounLike(term: Term): boolean {
  return hasTag(term, 'Noun') || hasTag(term, 'Pronoun') || hasTag(term, 'Gerund');
}

function isVerbLike(term: Term): boolean {
  return hasTag(term, 'Verb') || hasTag(term, 'Copula');
}

function isGerund(term: Term): boolean {
  return hasTag(term, 'Gerund');
}

function isPastTense(term: Term): boolean {
  return hasTag(term, 'PastTense') && !hasTag(term, 'PresentTense');
}

function isPluralTerm(term: Term): boolean {
  return hasTag(term, 'Plural') || IRREGULAR_PLURALS.has(term.normal);
}

function matchCase(sample: string, target: string): string {
  if (!target) return target;
  if (/^[A-Z]/.test(sample)) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target.charAt(0).toLowerCase() + target.slice(1);
}

function makeCandidate(
  ruleId: string,
  term: Term,
  replacement: string,
  confidence: number,
  category: string,
  rationale: string,
  provenance = 'IdiomOptima broad-coverage POS analyser'
): CorrectionCandidate {
  return {
    ruleId,
    start: term.start,
    end: term.end,
    original: term.text,
    replacement,
    confidence,
    category,
    rationale,
    provenance,
  };
}

function getSentences(text: string): Sentence[] {
  const raw = nlp(text).sentences().json({ offset: true }) as any[];
  return raw.map((sentence) => {
    const terms: Term[] = (sentence.terms ?? []).map((term: any) => ({
      text: term.text,
      normal: term.normal ?? term.text.toLowerCase(),
      tags: term.tags ?? [],
      start: term.offset?.start ?? 0,
      end: (term.offset?.start ?? 0) + (term.offset?.length ?? term.text.length),
      chunk: term.chunk,
      pre: term.pre,
      post: term.post,
    }));
    return {
      text: sentence.text,
      start: sentence.offset?.start ?? terms[0]?.start ?? 0,
      end:
        (sentence.offset?.start ?? terms[0]?.start ?? 0) +
        (sentence.offset?.length ?? sentence.text.length),
      terms,
    };
  });
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let previous = new Array<number>(n + 1);
  let current = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) previous[j] = j;
  for (let i = 1; i <= m; i++) {
    current[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost
      );
    }
    [previous, current] = [current, previous];
  }
  return previous[n];
}

function splitPossessive(text: string): { base: string; suffix: string } {
  const match = text.match(/^(.+?)(['’]s?)$/);
  if (!match) return { base: text, suffix: '' };
  return { base: match[1], suffix: match[2] };
}

function possessiveForm(text: string): string {
  const apostrophe = text.includes('’') ? '’' : "'";
  if (/s$/i.test(text)) return `${text}${apostrophe}`;
  return `${text}${apostrophe}s`;
}

function pluralizeNoun(word: string): string | null {
  const lower = word.toLowerCase();
  if (!lower || SINGULAR_LOOKING_PLURALS.has(lower) || isMassNoun(lower)) return null;
  const tagged = nlp(word).nouns().toPlural().text();
  if (tagged && tagged !== word) return tagged;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  return `${word}s`;
}

function adverbForm(word: string): string | null {
  const lower = word.toLowerCase();
  if (FLAT_ADVERBS.has(lower) || NON_ADVERBIAL_ADJECTIVES.has(lower)) return null;
  if (lower.endsWith('ly')) return null;
  const tagged = nlp(word).adjectives().toAdverb().text();
  if (tagged && tagged.toLowerCase() !== lower) return tagged;
  if (lower.endsWith('ic')) return `${word}ally`;
  if (lower.endsWith('y') && !/[aeiou]y$/.test(lower)) return `${word.slice(0, -1)}ily`;
  return `${word}ly`;
}

function conjugateVerb(word: string): Record<string, string> | null {
  const result = nlp(word).verbs().conjugate() as Record<string, string>[];
  if (!Array.isArray(result) || result.length === 0) return null;
  return result[0] ?? null;
}

function verbNumber(term: Term): 'singular' | 'plural' | null {
  const lower = term.normal;
  if (lower === 'is' || lower === 'was' || lower === 'has' || lower === 'does') return 'singular';
  if (lower === 'are' || lower === 'were' || lower === 'have' || lower === 'do') return 'plural';
  if (lower === 'am') return null;
  if (!hasTag(term, 'Verb') && !hasTag(term, 'Copula')) return null;
  const conjugation = conjugateVerb(lower);
  if (!conjugation) return null;
  const base = (conjugation.Infinitive ?? '').toLowerCase();
  const third = (conjugation.PresentTense ?? '').toLowerCase();
  if (!base || !third) return null;
  if (third === lower && base !== lower) return 'singular';
  if (base === lower && third !== lower) return 'plural';
  return null;
}

function targetVerb(term: Term, target: 'singular' | 'plural'): string | null {
  const lower = term.normal;
  const copula: Record<string, string> = {
    is: 'are',
    are: 'is',
    was: 'were',
    were: 'was',
    has: 'have',
    have: 'has',
    does: 'do',
    do: 'does',
  };
  if (copula[lower]) return copula[lower];
  const conjugation = conjugateVerb(lower);
  if (!conjugation) return null;
  return target === 'plural' ? conjugation.Infinitive ?? null : conjugation.PresentTense ?? null;
}

function findNearestNounLeft(terms: Term[], fromIndex: number): Term | null {
  for (let index = fromIndex; index >= 0; index--) {
    const term = terms[index];
    // The noun immediately before a comma can still be the antecedent
    // ("the articles, which was reviewed"), so test the noun first.
    if (isNounLike(term)) return term;
    if (/[.!?;:,]/.test(term.post ?? '')) break;
  }
  return null;
}

/**
 * A noun directly inside an "of" phrase ("the summary of the research
 * articles") is often not the head that controls a following relative verb.
 * Treating the nearest noun as the antecedent would produce unsafe edits, so
 * the analyser declines to guess in that case.
 */
function isInsidePrepositionalPhrase(terms: Term[], nounIndex: number): boolean {
  let steps = 0;
  for (let index = nounIndex - 1; index >= 0 && steps < 6; index--, steps++) {
    const term = terms[index];
    if (/[.!?;:]/.test(term.post ?? '')) return false;
    if (hasTag(term, 'Preposition')) return true;
    if (isLikelyFiniteVerb(term, terms, index)) return false;
    if (RELATIVE_PRONOUNS.has(term.normal)) return false;
  }
  return false;
}

function findSubject(terms: Term[], verbIndex: number): SubjectInfo | null {
  let index = verbIndex - 1;
  while (index >= 0 && (hasTag(terms[index], 'Adverb') || terms[index].normal === 'not')) {
    index--;
  }

  const nouns: Term[] = [];
  let coordinated = false;
  let sawOr = false;
  let sawFiniteVerb = false;
  let start = terms[verbIndex]?.start ?? 0;
  let end = terms[verbIndex]?.end ?? 0;
  let steps = 0;

  while (index >= 0 && steps < 22) {
    const term = terms[index];
    if (/^[.!?;:]$/.test(term.text)) break;

    // Punctuation is usually attached to the preceding term's `post` string.
    // A clause comma/colon after an already-collected noun means we have walked
    // into the previous clause (e.g. "... gains, but the writer brain is").
    if (nouns.length > 0 && /[,;:]/.test(term.post ?? '')) break;

    if (term.text === ',') {
      // A comma after we have already collected the subject normally marks the
      // end of the subject NP. A leading comma is skipped.
      if (nouns.length > 0) break;
      index--;
      steps++;
      continue;
    }

    // A relative pronoun introduces a relative clause.
    if (RELATIVE_PRONOUNS.has(term.normal)) {
      if (!sawFiniteVerb) {
        // If the relative clause already has its own subject between the
        // pronoun and the verb ("the book which I read"), that subject governs
        // the verb; the antecedent is only the subject when nothing intervenes
        // ("the articles, which was reviewed").
        if (nouns.length > 0) {
          // The left-most collected noun (surface order) is the relative
          // clause's own subject; anything nearer the verb is its object.
          const relativeSubject = nouns[nouns.length - 1];
          nouns.length = 0;
          nouns.push(relativeSubject);
          break;
        }
        // The verb being analysed belongs to the relative clause itself. Its
        // subject is the antecedent immediately to the left of the pronoun,
        // but a noun inside an "of" phrase is not a safe antecedent.
        const antecedent = findNearestNounLeft(terms, index - 1);
        const antecedentIndex = antecedent ? terms.indexOf(antecedent) : -1;
        if (!antecedent || isInsidePrepositionalPhrase(terms, antecedentIndex)) {
          return null;
        }
        nouns.length = 0;
        nouns.push(antecedent);
        break;
      }
      // A finite verb was already crossed, so the relative clause is closed
      // and this verb belongs to the matrix clause. If that relative clause had
      // its own overt subject ("... which the researcher reports, shows ..."),
      // the matrix subject is genuinely ambiguous, so decline to guess.
      if (nouns.length > 0) return null;
      nouns.length = 0;
      sawFiniteVerb = false;
      index--;
      steps++;
      continue;
    }

    // A new independent clause starts after but/so/yet. Do not reach into the
    // previous clause for a subject.
    if (nouns.length > 0 && ['but', 'so', 'yet', 'although', 'though', 'whereas'].includes(term.normal)) {
      break;
    }

    // Nouns collected to the right of a preposition are the object of that
    // preposition, not the subject ("the musculatures of body builders grows").
    // Discard them and keep walking to the real head.
    if (hasTag(term, 'Preposition') && nouns.length > 0) {
      nouns.length = 0;
      index--;
      steps++;
      continue;
    }

    if (hasTag(term, 'Conjunction') && term.normal === 'and' && nouns.length > 0) {
      // "..., and this is ..." starts a new clause; it is not a coordinated
      // subject ("the author and the athlete").
      const nextWord = terms[index + 1]?.normal;
      if (nextWord && ['i', 'you', 'he', 'she', 'it', 'we', 'they', 'this', 'that', 'these', 'those'].includes(nextWord)) {
        break;
      }
      coordinated = true;
    }
    if (hasTag(term, 'Conjunction') && term.normal === 'or' && nouns.length > 0) {
      sawOr = true;
    }

    if (isLikelyFiniteVerb(term, terms, index)) {
      // Cross a relative clause ("participants who speak ...") to reach the
      // antecedent, but stop at any other finite verb (clause boundary).
      // Participles used adjectivally ("the submitted research articles") are
      // not finite verbs and are skipped above by isLikelyFiniteVerb.
      const relativeBefore = terms
        .slice(Math.max(0, index - 4), index)
        .some((candidate) => RELATIVE_PRONOUNS.has(candidate.normal));
      if (relativeBefore) {
        sawFiniteVerb = true;
        index--;
        steps++;
        continue;
      }
      break;
    }

    // A past-tense verb followed by an object/preposition is finite, not an
    // attributive participle ("the committee gave to ..." vs "the submitted
    // research articles"). Crossing it means the verb under analysis belongs
    // to the matrix clause.
    if (isVerbLike(term) && isPastTense(term)) {
      const next = terms[index + 1];
      if (next && !isNounLike(next)) {
        const relativeBefore = terms
          .slice(Math.max(0, index - 4), index)
          .some((candidate) => RELATIVE_PRONOUNS.has(candidate.normal));
        if (relativeBefore) {
          sawFiniteVerb = true;
          index--;
          steps++;
          continue;
        }
        break;
      }
    }

    if (isNounLike(term)) {
      nouns.push(term);
      start = Math.min(start, term.start);
      end = Math.max(end, term.end);
    } else if (
      hasTag(term, 'Determiner') ||
      hasTag(term, 'Adjective') ||
      hasTag(term, 'Possessive') ||
      hasTag(term, 'Preposition') ||
      hasTag(term, 'Conjunction')
    ) {
      start = Math.min(start, term.start);
      end = Math.max(end, term.end);
    }

    index--;
    steps++;
  }

  if (nouns.length === 0) return null;
  // `nouns` is collected right-to-left, so nouns[0] is the syntactic head of a
  // simple noun phrase. For a coordination the leftmost conjunct is the more
  // informative label, but number is forced to plural below either way.
  const head = coordinated ? nouns[nouns.length - 1] : nouns[0];
  const headIndex = terms.indexOf(head);

  let number: SubjectInfo['number'];
  if (coordinated) {
    number = 'plural';
  } else if (sawOr) {
    number = 'unknown';
  } else if (hasTag(head, 'Gerund')) {
    // "They are holding" is a progressive verb, not a gerund subject.
    const beforeHead = terms[headIndex - 1]?.normal;
    if (beforeHead && ['am', 'is', 'are', 'was', 'were', 'be', 'been'].includes(beforeHead)) {
      return null;
    }
    number = 'singular';
  } else if (MASS_NOUN_PLURALS[head.normal]) {
    // The mass-noun rule will turn "musculatures" into the uncountable
    // "musculature", so agreement must follow the corrected form.
    number = 'singular';
  } else if (hasTag(head, 'Pronoun')) {
    if (['they', 'we', 'you'].includes(head.normal)) number = 'plural';
    else if (['he', 'she', 'it'].includes(head.normal)) number = 'singular';
    else number = 'unknown';
  } else if (isPluralTerm(head)) {
    number = 'plural';
  } else if (
    SINGULAR_LOOKING_PLURALS.has(head.normal) ||
    head.normal === 'data' ||
    head.normal === 'media'
  ) {
    number = 'unknown';
  } else if (isMassNoun(head.normal)) {
    number = 'singular';
  } else {
    number = 'singular';
  }

  return { number, head, start, end, coordinated };
}

function isMandativeContext(terms: Term[], verbIndex: number): boolean {
  const window = terms.slice(Math.max(0, verbIndex - 6), verbIndex).map((term) => term.normal);
  const thatIndex = window.lastIndexOf('that');
  if (thatIndex < 0) return false;
  return window.slice(0, thatIndex).some((word) => MANDATIVE_VERBS.has(word));
}

function isSubjunctiveContext(terms: Term[], verbIndex: number): boolean {
  const verb = terms[verbIndex]?.normal;
  if (verb !== 'were' && verb !== 'be') return false;
  const window = terms
    .slice(Math.max(0, verbIndex - 6), verbIndex)
    .map((term) => term.normal);
  return window.some((word) =>
    ['if', 'wish', 'wishes', 'suppose', 'supposing', 'unless'].includes(word)
  );
}

function isLikelyFiniteVerb(term: Term, terms: Term[], index: number): boolean {
  if (!isVerbLike(term)) return false;
  if (isGerund(term) || isPastTense(term)) {
    // Past copulas still inflect for number ("the book was" vs "the books
    // were"); other past-tense forms are number-invariant and are usually
    // participles when they appear attributively.
    if (!['was', 'were'].includes(term.normal)) return false;
  }
  if (['be', 'been', 'being', 'am'].includes(term.normal)) return false;
  if (MODALS.has(term.normal)) return false;
  const previous = terms[index - 1];
  if (previous) {
    if (previous.normal === 'to') return false;
    if (MODALS.has(previous.normal)) return false;
    if (
      (previous.normal === 'do' ||
        previous.normal === 'does' ||
        previous.normal === 'did') &&
      term.normal !== 'do' &&
      term.normal !== 'does'
    ) {
      return false;
    }
    if (
      ['is', 'are', 'was', 'were', 'has', 'have', 'had'].includes(previous.normal) &&
      !['is', 'are', 'was', 'were', 'has', 'have', 'had'].includes(term.normal)
    ) {
      return false;
    }
  }
  return true;
}

function addSpellingCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length; i++) {
      const term = sentence.terms[i];
      if (!/^[A-Za-z][A-Za-z'’]*$/.test(term.text)) continue;
      const { base, suffix } = splitPossessive(term.text);
      if (base.length < 3) continue;
      if (isProperNounAllowlisted(base)) continue;
      // Do not second-guess names: only lowercase words (or a capitalized
      // sentence-initial word whose lowercase form is a known typo) are checked.
      const lower = base.toLowerCase();
      const knownTypo = COMMON_TYPOS[lower];
      if (!knownTypo && /^[A-Z]/.test(base) && i !== 0) continue;

      if (knownTypo) {
        candidates.push({
          ruleId: 'BC-SPELL-TYPO-001',
          start: term.start,
          end: term.end,
          original: term.text,
          replacement: matchCase(base, knownTypo) + suffix,
          confidence: 0.995,
          category: 'SPELL',
          rationale: `Known typo "${base}" should be "${knownTypo}".`,
          provenance: 'IdiomOptima typo lexicon',
        });
        continue;
      }

      if (base.length <= 2) continue;
      const result = spellWord(base);
      if (result.correct) continue;
      const suggestions = result.suggestions
        .filter((suggestion) => /^[A-Za-z][A-Za-z-]*$/.test(suggestion))
        .filter((suggestion) => suggestion.toLowerCase() !== lower)
        .slice(0, 12);
      if (suggestions.length === 0) continue;

      const ranked = suggestions
        .map((suggestion) => ({
          suggestion,
          distance: editDistance(lower, suggestion.toLowerCase()),
          common: COMMON_WORD_PRIORITY.has(suggestion.toLowerCase()) ? 0 : 1,
        }))
        .filter((entry) => entry.distance <= 2)
        .sort((a, b) => a.distance - b.distance || a.common - b.common || a.suggestion.length - b.suggestion.length);

      const best = ranked[0];
      if (!best) continue;
      // Only offer high-confidence single-edit suggestions. Anything else is
      // left to the AI/user review layer rather than guessed.
      if (best.distance > 1) continue;
      candidates.push({
        ruleId: 'BC-SPELL-SUGGEST-001',
        start: term.start,
        end: term.end,
        original: term.text,
        replacement: matchCase(base, best.suggestion) + suffix,
        confidence: 0.94,
        category: 'SPELL',
        rationale: `"${base}" is not in the dictionary; nearest spelling is "${best.suggestion}".`,
        provenance: 'IdiomOptima bundled English dictionary',
      });
    }
  }

  return candidates;
}

function addAgreementCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const AUXILIARIES_BEFORE_BASE = new Set([
    'do', 'does', 'did',
    'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  ]);

  for (const sentence of sentences) {
    if (sentence.text.trim().endsWith('?')) continue;

    for (let i = 0; i < sentence.terms.length; i++) {
      const term = sentence.terms[i];
      if (!isLikelyFiniteVerb(term, sentence.terms, i)) continue;
      if (isMandativeContext(sentence.terms, i)) continue;
      if (isSubjunctiveContext(sentence.terms, i)) continue;

      // "did the team fail" / "can the team fail": the auxiliary already
      // carries agreement and the main verb is a bare infinitive.
      if (
        sentence.terms
          .slice(Math.max(0, i - 5), i)
          .some((candidate) => AUXILIARIES_BEFORE_BASE.has(candidate.normal))
      ) {
        continue;
      }

      // "notes and plans" / "deadlines, budgets and staffing": a noun that is
      // coordinated with another noun is not a verb, even though the tagger
      // offers a verb reading.
      // "notes and plans" / "deadlines, budgets and staffing": a word joined
      // to a noun by and/or is coordinated with that noun, not a new verb,
      // even when the tagger offers only a verb reading.
      const previous = sentence.terms[i - 1]?.normal;
      const next = sentence.terms[i + 1]?.normal;
      if (
        previous === 'and' ||
        previous === 'or' ||
        next === 'and' ||
        next === 'or'
      ) {
        continue;
      }

      const subject = findSubject(sentence.terms, i);
      if (!subject || subject.number === 'unknown') continue;

      const current = verbNumber(term);
      if (!current) continue;
      if (current === subject.number) continue;

      const target = targetVerb(term, subject.number);
      if (!target) continue;
      const replacement = matchCase(term.text, target);
      if (replacement === term.text) continue;

      const ruleId = subject.coordinated
        ? 'BC-SVA-COORD-001'
        : subject.number === 'plural'
        ? 'BC-SVA-PLURAL-001'
        : 'BC-SVA-SINGULAR-001';

      candidates.push(
        makeCandidate(
          ruleId,
          term,
          replacement,
          0.98,
          'AGR',
          `Subject "${subject.head.text}" is ${subject.number}; use "${target}" rather than "${term.text}".`
        )
      );
    }
  }

  return candidates;
}

function addQuantifierCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length; i++) {
      const term = sentence.terms[i];
      if (!QUANTIFIER_DETERMINERS.has(term.normal)) continue;

      let j = i + 1;
      // "many a student", "both the effects" and "several of the ..." are not
      // direct quantifier + bare singular noun constructions.
      if (
        j < sentence.terms.length &&
        ['a', 'an', 'the', 'of', 'this', 'that', 'these', 'those'].includes(
          sentence.terms[j].normal
        )
      ) {
        continue;
      }

      while (
        j < sentence.terms.length &&
        (hasTag(sentence.terms[j], 'Adjective') || hasTag(sentence.terms[j], 'Adverb'))
      ) {
        j++;
      }
      if (j >= sentence.terms.length) continue;
      const noun = sentence.terms[j];
      if (!hasTag(noun, 'Noun') || !hasTag(noun, 'Singular')) continue;
      if (isMassNoun(noun.normal) || SINGULAR_LOOKING_PLURALS.has(noun.normal)) continue;
      if (/^[A-Z]/.test(noun.text) && j !== 0) continue;
      if (sentence.terms[j + 1]?.normal === 'of') continue;

      const plural = pluralizeNoun(noun.text);
      if (!plural || plural === noun.text) continue;

      candidates.push(
        makeCandidate(
          'BC-DET-COUNT-001',
          noun,
          matchCase(noun.text, plural),
          0.98,
          'AGR',
          `Quantifier "${term.text}" requires a plural count noun; use "${plural}".`
        )
      );
    }
  }

  return candidates;
}

function addMassNounCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (const term of sentence.terms) {
      if (!hasTag(term, 'Noun') || !hasTag(term, 'Plural')) continue;
      const singular = MASS_NOUN_PLURALS[term.normal];
      if (!singular) continue;
      candidates.push(
        makeCandidate(
          'BC-MASS-PLURAL-001',
          term,
          matchCase(term.text, singular),
          0.99,
          'NUM',
          `"${term.text}" is the plural of a mass noun; use the uncountable "${singular}".`
        )
      );
    }
  }

  return candidates;
}

function addPossessiveCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length - 1; i++) {
      const first = sentence.terms[i];
      const second = sentence.terms[i + 1];
      if (!hasTag(first, 'Noun') || !hasTag(second, 'Noun')) continue;
      if (hasTag(first, 'Possessive') || hasTag(second, 'Possessive')) continue;
      if (!hasTag(first, 'Singular') || !hasTag(second, 'Singular')) continue;
      if (!PERSON_NOUNS.has(first.normal) || !BODY_PART_NOUNS.has(second.normal)) continue;
      if (/^[A-Z]/.test(first.text)) continue;
      if (sentence.terms[i - 1]?.normal === 'the' && second.normal === 'body') {
        // "the writer body" is still a compound, but keep the general path.
      }
      candidates.push(
        makeCandidate(
          'BC-POSS-COMPOUND-001',
          first,
          possessiveForm(first.text),
          0.98,
          'WORD',
          `"${first.text} ${second.text}" is a person + body-part compound; use the possessive "${possessiveForm(first.text)} ${second.text}".`
        )
      );
    }
  }

  return candidates;
}

function addAdverbCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length - 1; i++) {
      const first = sentence.terms[i];
      const second = sentence.terms[i + 1];
      if (!hasTag(first, 'Adjective')) continue;
      if (!hasTag(second, 'Adjective') && !hasTag(second, 'PastTense')) continue;
      // A comma marks a list of adjectives ("essential, urgent"), not an
      // adjective modifying another adjective.
      if (/[,;:]/.test(first.post ?? '')) continue;
      if (FLAT_ADVERBS.has(first.normal) || NON_ADVERBIAL_ADJECTIVES.has(first.normal)) continue;
      if (!/(?:ic|ical|al|ous|ive|ary|ory|able|ible|ful|less)$/i.test(first.normal)) continue;
      const adverb = adverbForm(first.text);
      if (!adverb || adverb.toLowerCase() === first.normal) continue;
      candidates.push(
        makeCandidate(
          'BC-ADV-ADJ-001',
          first,
          matchCase(first.text, adverb),
          0.98,
          'ADV',
          `"${first.text}" modifies the adjective "${second.text}"; use the adverb "${adverb}".`
        )
      );
    }
  }

  return candidates;
}

function addPronounCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length; i++) {
      const term = sentence.terms[i];
      if (term.normal !== 'his') continue;
      if (!hasTag(term, 'Pronoun') && !hasTag(term, 'Possessive')) continue;

      let antecedent: Term | null = null;
      for (let j = i - 1; j >= 0; j--) {
        const candidate = sentence.terms[j];
        if (isNounLike(candidate) && !hasTag(candidate, 'Pronoun')) {
          antecedent = candidate;
          break;
        }
        if (hasTag(candidate, 'Pronoun') && ['he', 'she', 'it', 'i'].includes(candidate.normal)) {
          break;
        }
      }
      if (!antecedent || !isPluralTerm(antecedent)) continue;
      if (SINGULAR_LOOKING_PLURALS.has(antecedent.normal)) continue;

      candidates.push(
        makeCandidate(
          'BC-PRON-AGR-001',
          term,
          matchCase(term.text, 'their'),
          0.9,
          'PRON',
          `Plural antecedent "${antecedent.text}" requires the possessive pronoun "their".`
        )
      );
    }
  }

  return candidates;
}

function addParallelVerbCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length; i++) {
      const gerund = sentence.terms[i];
      if (!isGerund(gerund)) continue;
      const before = sentence.terms.slice(Math.max(0, i - 3), i).map((term) => term.normal);
      if (!before.some((word) => ['is', 'are', 'was', 'were'].includes(word))) continue;

      for (let j = i + 1; j < Math.min(sentence.terms.length, i + 16); j++) {
        if (sentence.terms[j].normal !== 'and') continue;
        let k = j + 1;
        while (k < sentence.terms.length && hasTag(sentence.terms[k], 'Adverb')) k++;
        if (k >= sentence.terms.length) break;
        const verb = sentence.terms[k];
        if (!hasTag(verb, 'Verb') || isGerund(verb) || isPastTense(verb)) break;
        if (['be', 'have', 'do', 'is', 'are', 'was', 'were'].includes(verb.normal)) break;
        // A subject between "and" and the verb means this is a new clause.
        if (
          sentence.terms
            .slice(j + 1, k)
            .some((term) => isNounLike(term) || hasTag(term, 'Determiner'))
        ) {
          break;
        }
        const conjugation = conjugateVerb(verb.normal);
        const replacement = conjugation?.Gerund;
        if (!replacement) break;
        candidates.push(
          makeCandidate(
            'BC-PARALLEL-001',
            verb,
            matchCase(verb.text, replacement),
            0.9,
            'SYN',
            `Coordinated verb must match the gerund "${gerund.text}"; use "${replacement}".`
          )
        );
        break;
      }
    }
  }

  return candidates;
}

function addContractionCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const DETERMINERS = new Set([
    'a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his',
    'her', 'our', 'their', 'no', 'any', 'some', 'every', 'each', 'another',
  ]);
  const CONTRACTION_FOLLOWERS = new Set([
    'not', 'been', 'being', 'going', 'gonna', 'coming', 'raining', 'snowing',
    'getting', 'making', 'doing', 'having', 'about', 'time',
  ]);

  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length - 1; i++) {
      const term = sentence.terms[i];
      if (term.normal !== 'its') continue;
      const next = sentence.terms[i + 1];
      if (!next) continue;

      const possessiveNoun = hasTag(next, 'Noun') && !hasTag(next, 'Gerund');
      let isContraction = DETERMINERS.has(next.normal) || CONTRACTION_FOLLOWERS.has(next.normal);
      if (!isContraction && !possessiveNoun) {
        if (hasTag(next, 'Verb') || hasTag(next, 'Gerund') || hasTag(next, 'PastTense')) {
          isContraction = true;
        }
      }
      if (!isContraction) continue;

      const apostrophe = term.text.includes('’') ? '’' : "'";
      const replacement = matchCase(term.text, `it${apostrophe}s`);
      candidates.push(
        makeCandidate(
          'BC-CONTRACTION-ITS-001',
          term,
          replacement,
          0.98,
          'WORD',
          `"${term.text} ${next.text}" needs the contraction "${replacement}" rather than the possessive.`
        )
      );
    }
  }

  return candidates;
}

function addCollocationCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const entry of COLLOCATION_CORRECTIONS) {
    entry.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = entry.pattern.exec(text)) !== null) {
      const original = match[0];
      const replacement = matchCase(original, entry.replacement);
      candidates.push({
        ruleId: 'BC-COLLOC-001',
        start: match.index,
        end: match.index + original.length,
        original,
        replacement,
        confidence: entry.confidence,
        category: 'COLLOC',
        rationale: entry.rationale,
        provenance: `IdiomOptima collocation lexicon (${entry.id})`,
      });
    }
  }

  return candidates;
}

function dedupeAndFilter(
  candidates: CorrectionCandidate[],
  protectedSpans: ProtectedSpan[]
): CorrectionCandidate[] {
  const seen = new Set<string>();
  const output: CorrectionCandidate[] = [];
  for (const candidate of candidates) {
    if (candidate.start < 0 || candidate.end <= candidate.start) continue;
    if (candidate.original === candidate.replacement) continue;
    if (isRangeOverlappingProtected(candidate.start, candidate.end, protectedSpans)) continue;
    const key = `${candidate.start}:${candidate.end}:${candidate.replacement}:${candidate.ruleId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(candidate);
  }
  output.sort((a, b) => a.start - b.start || b.confidence - a.confidence);
  return output;
}

export function analyzeBroadCoverage(
  text: string,
  protectedSpans: ProtectedSpan[] = []
): CorrectionCandidate[] {
  if (!text.trim()) return [];
  const sentences = getSentences(text);
  const candidates: CorrectionCandidate[] = [
    ...addSpellingCandidates(text, sentences),
    ...addAgreementCandidates(sentences),
    ...addQuantifierCandidates(sentences),
    ...addMassNounCandidates(sentences),
    ...addPossessiveCandidates(sentences),
    ...addAdverbCandidates(sentences),
    ...addPronounCandidates(sentences),
    ...addParallelVerbCandidates(sentences),
    ...addContractionCandidates(sentences),
    ...addCollocationCandidates(text),
  ];
  return dedupeAndFilter(candidates, protectedSpans);
}

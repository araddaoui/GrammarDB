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
import { isKnownWord, spellWord } from './spellcheck';
import {
  BODY_PART_NOUNS,
  COLLOCATION_CORRECTIONS,
  COMMON_TYPOS,
  FLAT_ADVERBS,
  IRREGULAR_PLURALS,
  LESS_MASS_PLURALS,
  MANDATIVE_ADJECTIVES,
  MANDATIVE_VERBS,
  MASS_NOUN_PLURALS,
  MODALS,
  NON_ADVERBIAL_ADJECTIVES,
  PERSON_NOUNS,
  PREPOSITION_FRAMES,
  QUANTIFIER_DETERMINERS,
  RELATIVE_PRONOUNS,
  SINGULAR_LOOKING_PLURALS,
  isMassNoun,
  isProperNounAllowlisted,
} from './lexicon';
import {
  agreeVerb,
  baseFromGerund,
  baseFromPast,
  baseFromPresent,
  IRREGULAR_VERBS,
  isCountPlural,
  presentVerbInfo,
  gerund as toGerund,
  type AgreementClass,
  type GrammaticalPerson,
} from './morphology';
import { baseToPastParticiple, baseToPastTense, isPastParticipleToken } from './danglingModifiers';
import { analyzeCoverageGaps } from './coverageGaps';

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
  agreement: AgreementClass | 'unknown';
  person: GrammaticalPerson;
  head: Term;
  start: number;
  end: number;
  coordinated: boolean;
}

/**
 * Nouns with a dominant uncountable reading that the shared mass-noun table
 * deliberately leaves out because they also have ordinary count readings
 * ("a work of art", "a time to rest"). The indefinite-article analyser must
 * not insert "a/an" before their predicative use ("The key is hard work").
 */
/** Plural measure nouns that act as a singular amount in "Ten years is a long time". */
const MEASURE_AMOUNT_NOUNS = new Set([
  'years',
  'months',
  'weeks',
  'days',
  'hours',
  'minutes',
  'seconds',
  'decades',
  'centuries',
  'miles',
  'kilometers',
  'kilometres',
  'kilograms',
  'pounds',
  'dollars',
  'euros',
  'meters',
  'metres',
  'liters',
  'litres',
]);

const UNCOUNTABLE_PREDICATE_NOUNS = new Set([
  'work',
  'news',
  'money',
  'music',
  'progress',
  'homework',
  'housework',
  'bread',
  'rice',
  'food',
  'time',
  'health',
  'happiness',
  'patience',
  'courage',
  'electricity',
  'energy',
  'pollution',
  'rain',
  'snow',
  'wind',
  'air',
  'light',
  'laughter',
  'salt',
  'sugar',
  'coffee',
  'tea',
  'milk',
]);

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

/**
 * Wh-words and subordinators that `compromise` can tag as prepositions. They
 * introduce a clause, so a noun they precede is a subject, not their object.
 */
const SUBORDINATOR_LIKE: ReadonlySet<string> = new Set([
  'after',
  'although',
  'as',
  'because',
  'before',
  'how',
  'if',
  'once',
  'since',
  'than',
  'that',
  'though',
  'unless',
  'until',
  'when',
  'whenever',
  'where',
  'whereas',
  'wherever',
  'whether',
  'which',
  'while',
  'who',
  'whom',
  'whose',
  'why',
]);

function hasTag(term: Term, tag: string): boolean {
  return term.tags.includes(tag);
}

function isNounLike(term: Term): boolean {
  // Possessive determiners ("its", "their", "my") are tagged as nouns by the
  // tagger but they modify a following noun; they are not the subject head.
  // Standalone possessive pronouns ("mine", "theirs") remain noun-like.
  if (hasTag(term, 'Possessive') && !hasTag(term, 'Pronoun')) return false;
  return (
    hasTag(term, 'Noun') ||
    hasTag(term, 'Pronoun') ||
    hasTag(term, 'Gerund') ||
    // "one" is tagged Cardinal, not Noun, but it is a valid subject head
    // ("the biggest one is").
    hasTag(term, 'Cardinal')
  );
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
  const lower = term.normal;
  if (IRREGULAR_PLURALS.has(lower)) return true;
  // `compromise` sometimes tags a singular agent noun as plural ("supervisor").
  // A count plural must carry an -s/-es surface form; irregulars are handled
  // above and singular-looking plurals are excluded before this check.
  return hasTag(term, 'Plural') && /(?:[^s]s|es)$/.test(lower);
}

const KIND_OF_HEADS = new Set([
  'kind', 'kinds',
  'type', 'types',
  'form', 'forms',
  'sort', 'sorts',
  'category', 'categories',
  'class', 'classes',
  'variety', 'varieties',
]);

/**
 * Collectives whose members are people. British English commonly uses a
 * plural verb/pronoun with these ("the family have their..."), so they stay
 * dialect-neutral suggestions rather than deterministic US-style rewrites.
 */
const HUMAN_COLLECTIVES = new Set([
  'family', 'staff', 'audience', 'team', 'group', 'majority', 'minority',
  'public', 'crowd', 'crew', 'faculty', 'generation',
]);

/**
 * Institutional collectives take "which/its" deterministically under the
 * engine's neutral/US default. Human collectives are handled separately.
 */
const INSTITUTIONAL_COLLECTIVES = new Set([
  'committee', 'board', 'panel', 'jury', 'agency', 'company', 'organization',
  'government', 'department', 'university', 'institution', 'council',
  'commission', 'authority', 'bureau', 'court', 'senate', 'parliament',
]);

/** Verbs whose base form is identical to the simple past ("let", "put", ...). */
const ZERO_PAST_VERBS = new Set([
  'bet', 'burst', 'cast', 'cost', 'cut', 'fit', 'hit', 'hurt', 'let', 'put',
  'quit', 'read', 'rid', 'set', 'shed', 'shut', 'slit', 'split', 'spread',
  'thrust', 'upset', 'wed', 'wet',
]);

/** Noun/verb homographs frequent as the head of compound nouns ("engine run"). */
const COMPOUND_NOUN_VERB_HOMOGRAPHS = new Set([
  'run', 'test', 'check', 'plan', 'report', 'record', 'study', 'survey',
  'review', 'change', 'impact', 'result', 'control', 'design', 'track',
  'increase', 'decrease', 'output', 'input', 'update',
]);

/** Count quantifiers that need a partitive with a mass noun ("two pieces of advice"). */
const COUNT_QUANTIFIERS: ReadonlySet<string> = new Set([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'twenty', 'hundred', 'thousand', 'million', 'several',
  'many', 'few', 'multiple', 'numerous', 'various', 'both', 'these', 'those',
]);

/**
 * Partitive quantifiers ("each/every/either/neither of ...") take singular
 * agreement; plural partitives ("all/some/many of ...") depend on the noun
 * inside the "of" phrase, so they are left untouched.
 */
const PARTITIVE_SINGULAR_QUANTIFIERS = new Set([
  'each', 'every', 'either', 'neither', 'one',
]);
const PARTITIVE_PLURAL_QUANTIFIERS = new Set([
  'all', 'some', 'many', 'most', 'both', 'several', 'few', 'any', 'none',
]);

/**
 * "A number/variety/majority of [plural]" is notional plural even though the
 * head noun is singular. The general agreement analyser must not force a
 * singular verb here; dedicated quantifier rules own the is/was cases.
 */
const NOTIONAL_PLURAL_HEADS = new Set([
  'number', 'variety', 'majority', 'range', 'proportion', 'lot', 'couple',
]);

/**
 * True when the antecedent is the noun inside a quantified "kind of" phrase:
 * "kinds of error that appears". The relative clause's agreement is owned by
 * AGR-REL-KIND-001; the general subject-verb rule must not re-analyse the
 * inner noun and reverse it on a later pass.
 */
function isKindOfQuantifiedAntecedent(terms: Term[], antecedentIndex: number): boolean {
  if (antecedentIndex < 2) return false;
  let index = antecedentIndex - 1;
  while (
    index >= 0 &&
    (hasTag(terms[index], 'Adjective') ||
      hasTag(terms[index], 'Determiner') ||
      hasTag(terms[index], 'Possessive'))
  ) {
    index--;
  }
  if (terms[index]?.normal !== 'of') return false;
  const head = terms[index - 1];
  return head !== undefined && KIND_OF_HEADS.has(head.normal);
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

function clauseBoundsForAnchor(
  terms: Term[],
  sentenceStart: number,
  sentenceEnd: number,
  anchor: number
): { start: number; end: number } {
  let start = sentenceStart;
  for (const term of terms) {
    if (term.start >= anchor) break;
    // Compromise attaches trailing punctuation to the preceding term ("file,").
    if (
      PAST_FRAME_SUBORDINATORS.has(term.normal) ||
      /[,;:]$/.test(term.text) ||
      /[,;:]/.test(term.post ?? '')
    ) {
      start = term.end;
    }
  }
  let end = sentenceEnd;
  for (const term of terms) {
    if (term.start < anchor) continue;
    if (PAST_FRAME_SUBORDINATORS.has(term.normal)) {
      end = term.start;
      break;
    }
    const commaIndex = term.text.search(/[,;:]/);
    if (commaIndex >= 0) {
      end = term.start + commaIndex;
      break;
    }
    if (/[,;:]/.test(term.pre ?? '')) {
      end = term.start;
      break;
    }
  }
  return { start, end };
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

/**
 * Irregular pasts whose regularized form is also a valid or attested English
 * word (e.g. "hanged", "lied", "costed", "payed") stay out of the curated
 * overregularization map so they are never rewritten.
 */
const AMBIGUOUS_OVERREGULARIZED_BASES = new Set([
  'arise', 'awake', 'be', 'bear', 'beat', 'bend', 'bet', 'broadcast', 'burst',
  'cost', 'cut', 'hang', 'hit', 'hurt', 'kneel', 'lay', 'lie', 'light', 'pay',
  'put', 'read', 'ring', 'rise', 'set', 'shine', 'shut', 'sing', 'spring',
  'spread', 'sting', 'wake', 'win',
]);

/**
 * Short "consonant-vowel-consonant" irregular verbs are overregularized with a
 * doubled final consonant as well as a plain "-ed": "runned", "swimmed",
 * "sitted". Because an irregular simple past is never a "-ed" form, both the
 * plain and doubled spellings are always errors, so both map to the true past.
 */
const OVERREGULARIZED_PAST: Readonly<Record<string, string>> = Object.freeze(
  (() => {
    const entries: Array<[string, string]> = [];
    for (const [base, forms] of Object.entries(IRREGULAR_VERBS)) {
      if (AMBIGUOUS_OVERREGULARIZED_BASES.has(base)) continue;
      const plain = base.endsWith('e') ? `${base}d` : `${base}ed`;
      if (plain !== forms.past) entries.push([plain, forms.past]);
      // Doubled final consonant for short monosyllabic CVC bases. The final
      // consonant is never w/x/y, so "play"/"stay" never double.
      if (
        base.length >= 3 &&
        base.length <= 5 &&
        /^[bcdfghjklmnpqrstvw][aeiou][bcdfghjklmnpqrstvz]$/.test(base.slice(-3))
      ) {
        const doubled = `${base}${base.slice(-1)}ed`;
        if (doubled !== forms.past) entries.push([doubled, forms.past]);
      }
    }
    return Object.fromEntries(entries);
  })()
);

/** Regular inflections of known dictionary words must not trigger spell suggestions. */
function isRegularInflectionOfKnownWord(word: string): boolean {
  const lower = word.toLowerCase();
  if (lower.length < 4) return false;
  const stems: string[] = [];
  if (/(?:s|es)$/.test(lower)) stems.push(lower.slice(0, -1), lower.slice(0, -2));
  if (/ed$/.test(lower)) stems.push(lower.slice(0, -2), lower.slice(0, -1));
  if (/ing$/.test(lower)) stems.push(lower.slice(0, -3), `${lower.slice(0, -3)}e`);
  if (/ies$/.test(lower)) stems.push(`${lower.slice(0, -3)}y`);
  if (/ly$/.test(lower)) stems.push(lower.slice(0, -2));
  if (/er$|est$/.test(lower)) stems.push(lower.replace(/(?:er|est)$/, ''), lower.replace(/(?:er|est)$/, 'e'));
  return stems.some((stem) => stem.length >= 3 && isKnownWord(stem));
}

function splitPossessive(text: string): { base: string; suffix: string } {
  const match = text.match(/^(.+?)(['â€™]s?)$/);
  if (!match) return { base: text, suffix: '' };
  return { base: match[1], suffix: match[2] };
}

function possessiveForm(text: string): string {
  const apostrophe = text.includes('â€™') ? 'â€™' : "'";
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

function verbAgreement(term: Term): { base: string; agreement: AgreementClass } | null {
  if (!isVerbLike(term)) return null;
  return presentVerbInfo(term.normal);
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
    if (isLikelyFiniteVerb(term, terms, index)) {
      // A past participle used attributively ("the submitted research
      // articles") is not a clause boundary; keep walking to the preposition.
      const next = terms[index + 1];
      const attributiveParticiple =
        hasTag(term, 'PastTense') && next !== undefined && hasTag(next, 'Noun');
      if (!attributiveParticiple) return false;
    }
    if (RELATIVE_PRONOUNS.has(term.normal)) return false;
  }
  return false;
}

/**
 * Nouns that commonly introduce a content clause with complementizer "that"
 * ("the fact that ...", "the possibility that ...") rather than a relative
 * clause. Used to keep complementizer "that" from being treated as a relative
 * pronoun by agreement/resumptive detectors.
 */
const COMPLEMENT_TAKING_NOUNS: ReadonlySet<string> = new Set([
  'fact', 'idea', 'belief', 'claim', 'suggestion', 'news', 'possibility',
  'evidence', 'hope', 'fear', 'view', 'opinion', 'notion', 'assumption',
  'conclusion', 'realization', 'sense', 'sign', 'chance', 'doubt',
  'guarantee', 'promise', 'rumor', 'rumour', 'theory', 'thought',
  'understanding', 'warning', 'wish', 'likelihood', 'certainty',
  'probability', 'indication', 'impression', 'feeling',
]);

/**
 * "that" is a relative pronoun only when it follows a noun antecedent.
 * After a reporting verb, pronoun, adjective or preposition it is the
 * complementizer ("He said that ...", "He told us that ..."), which must not
 * be treated as a relative pronoun. Content-clause nouns ("the fact that ...")
 * are also excluded because the clause's own subject follows "that".
 */
function isRelativeThatPronoun(terms: Term[], index: number): boolean {
  const previous = terms[index - 1];
  if (!previous) return false;
  if (!(hasTag(previous, 'Noun') || hasTag(previous, 'ProperNoun'))) return false;
  if (hasTag(previous, 'Pronoun') || hasTag(previous, 'Verb')) return false;
  if (COMPLEMENT_TAKING_NOUNS.has(previous.normal)) return false;
  return true;
}

/** True when a genuine relative pronoun occurs shortly before `index`. */
function hasRelativePronounBefore(terms: Term[], index: number): boolean {
  for (let i = Math.max(0, index - 4); i < index; i++) {
    const candidate = terms[i];
    if (!RELATIVE_PRONOUNS.has(candidate.normal)) continue;
    if (candidate.normal === 'that' && !isRelativeThatPronoun(terms, i)) continue;
    return true;
  }
  return false;
}

function findSubject(terms: Term[], verbIndex: number): SubjectInfo | null {
  const immediatePrevious = terms[verbIndex - 1];
  // Expletive "there" is not a lexical subject; "there is few information"
  // and "there are many reasons" are handled by the dedicated expletive rules.
  if (
    immediatePrevious &&
    (immediatePrevious.normal === 'there' || hasTag(immediatePrevious, 'There'))
  ) {
    return null;
  }

  let index = verbIndex - 1;
  while (index >= 0 && (hasTag(terms[index], 'Adverb') || terms[index].normal === 'not')) {
    index--;
  }

  const nouns: Term[] = [];
  let coordinated = false;
  let sawOr = false;
  let sawFiniteVerb = false;
  let lastFiniteVerbIndex = -1;
  let partitiveQuantifier: Term | null = null;
  let start = terms[verbIndex]?.start ?? 0;
  let end = terms[verbIndex]?.end ?? 0;
  let steps = 0;

  while (index >= 0 && steps < 22) {
    const term = terms[index];
    if (/^[.!?;:]$/.test(term.text)) break;

    // Punctuation is usually attached to the preceding term's `post` string.
    // A clause comma/colon after an already-collected noun means we have walked
    // into the previous clause (e.g. "... gains, but the writer brain is").
    // A clause-terminating semicolon or colon ends the search unconditionally;
    // a comma only after a noun has already been collected (a leading comma is
    // a list boundary, not an NP boundary).
    if (/[;:]/.test(term.post ?? '')) break;
    if (nouns.length > 0 && /,/.test(term.post ?? '')) break;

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
      // Complementizer "that" ("He said that the findings were") is not a
      // relative pronoun. Stop at it with the embedded clause's subject NP
      // intact; walking further left would cross into the matrix clause.
      if (term.normal === 'that' && !isRelativeThatPronoun(terms, index)) {
        if (nouns.length > 0) break;
        index--;
        steps++;
        continue;
      }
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
        // subject is the antecedent to the left of the pronoun. An immediately
        // adjacent noun is a safe antecedent even inside an "of" phrase
        // ("the number of scholars who publishes"); a more distant noun inside
        // a prepositional phrase is not ("the summary of the articles which").
        const antecedent = findNearestNounLeft(terms, index - 1);
        const antecedentIndex = antecedent ? terms.indexOf(antecedent) : -1;
        const separatedByComma =
          /,/.test(antecedent?.post ?? '') ||
          terms
            .slice(Math.max(0, antecedentIndex + 1), index)
            .some((term) => term.normal === ',' || /,/.test(term.post ?? ''));
        const immediatelyAdjacent =
          antecedentIndex >= 0 &&
          !separatedByComma &&
          terms
            .slice(antecedentIndex + 1, index)
            .every((term) => hasTag(term, 'Adjective') || hasTag(term, 'Determiner'));
        if (
          !antecedent ||
          (!immediatelyAdjacent && isInsidePrepositionalPhrase(terms, antecedentIndex))
        ) {
          return null;
        }
        nouns.length = 0;
        nouns.push(antecedent);
        break;
      }
      // A finite verb was already crossed, so the relative clause is closed
      // and this verb belongs to the matrix clause. Nouns collected to the
      // right of that verb are its objects ("the survey were" in "participants
      // who completed the survey were"); drop them and keep walking to the
      // matrix head. A noun to the left of the relative verb is its subject
      // ("... which the researcher reports, shows ..."), where the matrix
      // subject is genuinely ambiguous, so decline to guess.
      if (nouns.length > 0) {
        const objectOnly = nouns.every((noun) => terms.indexOf(noun) > lastFiniteVerbIndex);
        if (!objectOnly) return null;
      }
      nouns.length = 0;
      sawFiniteVerb = false;
      index--;
      steps++;
      continue;
    }

    // A new independent clause starts after but/so/yet. Do not reach into the
    // previous clause for a subject, even when no noun has been collected yet
    // ("... reasons, but the biggest one is").
    if (['but', 'so', 'yet', 'although', 'though', 'whereas'].includes(term.normal)) {
      break;
    }

    // A wh-word or subordinator ("... situations where ethical considerations
    // plays a role") opens the clause whose subject we have already collected
    // to its right. Stop instead of walking into the preceding clause.
    if (
      nouns.length > 0 &&
      ['where', 'when', 'whenever', 'why', 'how', 'whether', 'if', 'unless', 'that'].includes(
        term.normal
      )
    ) {
      break;
    }

    // Nouns collected to the right of a preposition are the object of that
    // preposition, not the subject ("the musculatures of body builders grows").
    // Discard them and keep walking to the real head. Wh-words and
    // subordinators are sometimes mis-tagged as prepositions ("how I write");
    // they introduce a clause and must not swallow its subject.
    if (
      hasTag(term, 'Preposition') &&
      nouns.length > 0 &&
      !SUBORDINATOR_LIKE.has(term.normal)
    ) {
      // "decided to postpone ... until it will finish": "to" after a verb is
      // the infinitive marker, not a preposition. It must not discard the
      // subordinate clause's own subject candidates to its right.
      const previousTerm = terms[index - 1];
      if (
        term.normal === 'to' &&
        previousTerm !== undefined &&
        (isVerbLike(previousTerm) || hasTag(previousTerm, 'Modal'))
      ) {
        index--;
        steps++;
        continue;
      }
      // "each of them", "neither of the students": the quantifier before "of"
      // is the subject head, not the noun or pronoun after it. Treat it as a
      // partitive so agreement follows the quantifier instead of reaching into
      // the previous clause.
      if (term.normal === 'of') {
        const quantifier = terms[index - 1];
        const quantifierWord = quantifier?.normal;
        // "a number of participants have": notional plural, leave it alone.
        if (
          quantifierWord &&
          NOTIONAL_PLURAL_HEADS.has(quantifierWord) &&
          ['a', 'an'].includes(terms[index - 2]?.normal ?? '')
        ) {
          // "a number of participants", "a variety of methods": the notional
          // head is the noun after "of". Agreement follows that noun, not the
          // quantifier. If the noun after "of" is singular or uncountable the
          // phrase stays singular ("a variety of evidence was").
          const notionalHead = nouns[0];
          if (
            !notionalHead ||
            isMassNoun(notionalHead.normal) ||
            SINGULAR_LOOKING_PLURALS.has(notionalHead.normal)
          ) {
            return null;
          }
          const pluralHead = isPluralTerm(notionalHead);
          return {
            number: pluralHead ? 'plural' : 'singular',
            agreement: pluralHead ? 'non-third-singular' : 'third-singular',
            person: 'third',
            head: quantifier,
            start: Math.min(start, quantifier.start),
            end: Math.max(end, notionalHead.end),
            coordinated: false,
          };
        }
        if (
          quantifierWord &&
          (PARTITIVE_SINGULAR_QUANTIFIERS.has(quantifierWord) ||
            PARTITIVE_PLURAL_QUANTIFIERS.has(quantifierWord))
        ) {
          partitiveQuantifier = quantifier;
          start = Math.min(start, quantifier.start);
          end = Math.max(end, quantifier.end);
          break;
        }
      }
      nouns.length = 0;
      index--;
      steps++;
      continue;
    }

    if (hasTag(term, 'Conjunction') && term.normal === 'and' && nouns.length > 0) {
      // A comma + "and" that follows a clause with its own finite verb starts
      // a new independent clause, not a coordinated subject. In "the method is
      // better, and the outcome depends ..." the subject is "the outcome";
      // "method and outcome" is not a single subject.
      const commaBefore =
        terms[index - 1]?.normal === ',' ||
        /,/.test(terms[index - 1]?.post ?? '');
      if (commaBefore) {
        let sawVerbInLeftClause = false;
        for (let j = index - 2; j >= 0; j--) {
          const leftTerm = terms[j];
          if (leftTerm.normal === ',' || /^[.!?;:]$/.test(leftTerm.text)) break;
          const leftClauseHasVerb =
            hasTag(leftTerm, 'Verb') ||
            hasTag(leftTerm, 'PastTense') ||
            hasTag(leftTerm, 'Copula') ||
            hasTag(leftTerm, 'Auxiliary') ||
            hasTag(leftTerm, 'Modal');
          if (leftClauseHasVerb) {
            sawVerbInLeftClause = true;
            break;
          }
        }
        if (sawVerbInLeftClause) break;
      }
      // "..., and this is ..." starts a new clause; it is not a coordinated
      // subject ("the author and the athlete").
      const nextWord = terms[index + 1]?.normal;
      if (nextWord && ['i', 'you', 'he', 'she', 'it', 'we', 'they', 'this', 'that', 'these', 'those'].includes(nextWord)) {
        break;
      }
      // "..., and its author is ..." starts a new clause whose subject is
      // "its author"; it is not a coordinated subject with the previous NP.
      if (
        nextWord &&
        ['its', 'his', 'her', 'their', 'our', 'my', 'your'].includes(nextWord)
      ) {
        break;
      }
      // A sentence-initial "And her advice was ..." is not a coordination:
      // there is no conjunct to the left of "and".
      const left = terms[index - 1];
      const leftIsConjunct =
        left !== undefined &&
        (isNounLike(left) ||
          hasTag(left, 'Determiner') ||
          hasTag(left, 'Adjective') ||
          hasTag(left, 'Possessive'));
      if (!leftIsConjunct) break;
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
      const relativeBefore = hasRelativePronounBefore(terms, index);
      if (relativeBefore) {
        sawFiniteVerb = true;
        lastFiniteVerbIndex = index;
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
      const relativeBefore = hasRelativePronounBefore(terms, index);

      // In "the man who I met is ..." / "the man who met me is ...", the past
      // verb belongs to the relative clause and the matrix subject is to its
      // left. Do not read the relative clause's subject or object as the
      // subject of the matrix verb.
      if (relativeBefore) {
        sawFiniteVerb = true;
        lastFiniteVerbIndex = index;
        index--;
        steps++;
        continue;
      }

      // A past participle immediately before "was/were/has/have" is part of
      // that auxiliary's verb phrase ("methods was used"), not a finite verb
      // that closes the clause. Keep walking to the subject.
      if (
        next &&
        ['is', 'are', 'am', 'was', 'were', 'be', 'been', 'being', 'has', 'have', 'had'].includes(
          next.normal
        )
      ) {
        index--;
        steps++;
        continue;
      }
      if (next && !isNounLike(next)) {
        break;
      }
    }

    if (
      isNounLike(term) &&
      // "The paper itself were": the reflexive intensifier modifies the head
      // and must not replace it as the agreement controller.
      !hasTag(term, 'Reflexive') &&
      !(
        hasTag(term, 'Possessive') &&
        hasTag(term, 'Pronoun') &&
        terms[index + 1] !== undefined &&
        hasTag(terms[index + 1], 'Noun')
      )
    ) {
      nouns.push(term);
      start = Math.min(start, term.start);
      end = Math.max(end, term.end);
      // A finite subject pronoun ends the subject NP: "changed how I writes".
      // Do not keep walking left into a preceding subordinate or relative
      // clause. Coordinated pronouns ("he and she") and partitive phrases
      // ("neither of us") continue to their head.
      const previousWord = terms[index - 1]?.normal;
      if (
        hasTag(term, 'Pronoun') &&
        !hasTag(term, 'Possessive') &&
        !sawFiniteVerb &&
        !coordinated &&
        previousWord !== 'and' &&
        previousWord !== 'or' &&
        previousWord !== 'of'
      ) {
        break;
      }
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

  if (partitiveQuantifier) {
    if (PARTITIVE_SINGULAR_QUANTIFIERS.has(partitiveQuantifier.normal)) {
      return {
        number: 'singular',
        agreement: 'third-singular',
        person: 'third',
        head: partitiveQuantifier,
        start,
        end,
        coordinated: false,
      };
    }
    // Plural partitives ("all of the data", "most of the work") depend on the
    // noun inside the of-phrase; decline to guess rather than force agreement.
    return null;
  }

  if (nouns.length === 0) return null;
  // `nouns` is collected right-to-left, so nouns[0] is the syntactic head of a
  // simple noun phrase. For a coordination the leftmost conjunct is the more
  // informative label, but number is forced to plural below either way.
  let head = coordinated ? nouns[nouns.length - 1] : nouns[0];
  // A sentence- or clause-initial gerund is the head of its own phrase even
  // when its object is a plural noun ("Writing papers in English is ..."). The
  // object noun sits closer to the verb, so it must not become the agreement
  // controller.
  if (!coordinated && !sawOr) {
    const clauseInitialGerund = nouns.find((noun) => {
      if (!hasTag(noun, 'Gerund')) return false;
      const idx = terms.indexOf(noun);
      const previous = terms[idx - 1];
      if (!previous) return true;
      if (/^[.!?;:]$/.test(previous.text) || previous.normal === ',') return true;
      return ['and', 'but', 'or', 'so'].includes(previous.normal);
    });
    if (clauseInitialGerund) head = clauseInitialGerund;
  }
  // A gerund immediately after a noun phrase is a reduced relative modifier
  // ("The results obtaining from the survey were clear"), not the subject
  // head. Keep the clause-initial gerund-subject handling above intact.
  if (!coordinated && hasTag(head, 'Gerund')) {
    const candidateHeadIndex = terms.indexOf(head);
    const beforeHead = terms[candidateHeadIndex - 1];
    if (
      beforeHead &&
      isNounLike(beforeHead) &&
      !hasTag(beforeHead, 'Gerund') &&
      !hasTag(beforeHead, 'Pronoun')
    ) {
      const nounHead = nouns.find((noun) => !hasTag(noun, 'Gerund') && isNounLike(noun));
      if (nounHead) head = nounHead;
    }
  }
  const headIndex = terms.indexOf(head);

  let number: SubjectInfo['number'];
  let agreement: AgreementClass | 'unknown';
  let person: GrammaticalPerson = 'third';

  if (coordinated) {
    number = 'plural';
    agreement = 'non-third-singular';
  } else if (sawOr) {
    number = 'unknown';
    agreement = 'unknown';
  } else if (hasTag(head, 'ProperNoun')) {
    // Proper-name number is lexical: "The Beatles were", "The Smiths were".
    // Never force a proper noun into singular agreement from its surface form.
    number = 'unknown';
    agreement = 'unknown';
  } else if (hasTag(head, 'Gerund')) {
    // "They are holding" is a progressive verb, not a gerund subject.
    const beforeHead = terms[headIndex - 1]?.normal;
    if (beforeHead && ['am', 'is', 'are', 'was', 'were', 'be', 'been'].includes(beforeHead)) {
      return null;
    }
    number = 'singular';
    agreement = 'third-singular';
  } else if (MASS_NOUN_PLURALS[head.normal]) {
    // The mass-noun rule will turn "musculatures" into the uncountable
    // "musculature", so agreement must follow the corrected form.
    number = 'singular';
    agreement = 'third-singular';
  } else if (hasTag(head, 'Pronoun')) {
    if (head.normal === 'i') {
      number = 'singular';
      person = 'first';
      agreement = 'non-third-singular';
    } else if (head.normal === 'you') {
      number = 'singular';
      person = 'second';
      agreement = 'non-third-singular';
    } else if (head.normal === 'we') {
      number = 'plural';
      person = 'first';
      agreement = 'non-third-singular';
    } else if (head.normal === 'they') {
      number = 'plural';
      agreement = 'non-third-singular';
    } else if (['he', 'she', 'it', 'one'].includes(head.normal)) {
      number = 'singular';
      agreement = 'third-singular';
    } else {
      number = 'unknown';
      agreement = 'unknown';
    }
  } else if (
    head.normal === 'others' &&
    !['each', 'another'].includes(terms[headIndex - 1]?.normal ?? '')
  ) {
    // "others" is a plural-only pronoun; the tagger often labels it singular.
    // In "each others books" the reciprocal rule owns the phrase, so do not
    // read "others" as the subject of the following noun/verb.
    number = 'plural';
    agreement = 'non-third-singular';
  } else if (
    SINGULAR_LOOKING_PLURALS.has(head.normal) ||
    head.normal === 'data' ||
    head.normal === 'media'
  ) {
    number = 'unknown';
    agreement = 'unknown';
  } else if (isMassNoun(head.normal)) {
    number = 'singular';
    agreement = 'third-singular';
  } else if (isPluralTerm(head)) {
    number = 'plural';
    agreement = 'non-third-singular';
  } else {
    number = 'singular';
    agreement = 'third-singular';
  }

  return { number, agreement, person, head, start, end, coordinated };
}

// Verbs that take an object followed by a bare infinitive ("let her decide",
// "made the child clean", "saw him leave"). That infinitive is not a finite
// agreement verb, and an object pronoun after the governor is not a possessive
// determiner.
const BARE_INFINITIVE_GOVERNORS: ReadonlySet<string> = new Set([
  'let', 'lets', 'make', 'makes', 'made', 'help', 'helps', 'helped',
  'have', 'has', 'had', 'see', 'sees', 'saw', 'hear', 'hears', 'heard',
  'watch', 'watches', 'watched', 'feel', 'feels', 'felt',
  'notice', 'notices', 'noticed',
]);

const BARE_INFINITIVE_BLOCKERS: ReadonlySet<string> = new Set([
  'who', 'whom', 'whose', 'which', 'and', 'but', 'or', 'so', 'yet',
  'because', 'although', 'though', 'while', 'when', 'where', 'if',
  'unless', 'until', 'since', 'as', 'than',
]);

/** True when the verb at `verbIndex` is the bare infinitive complement of a causative or perception verb. */
function isBareInfinitiveComplement(terms: Term[], verbIndex: number): boolean {
  let sawObject = false;
  let sawNominalHead = false;
  for (let j = verbIndex - 1; j >= Math.max(0, verbIndex - 5); j--) {
    const term = terms[j];
    if (/[,;:.!?]/.test(term.text) || /[,;:.!?]/.test(term.post ?? '')) return false;
    if (BARE_INFINITIVE_GOVERNORS.has(term.normal)) return sawObject && sawNominalHead;
    if (BARE_INFINITIVE_BLOCKERS.has(term.normal)) return false;
    if (term.normal === 'that') {
      const next = terms[j + 1];
      if (next && (hasTag(next, 'Noun') || hasTag(next, 'Adjective'))) {
        sawObject = true;
        if (hasTag(next, 'Noun')) sawNominalHead = true;
        continue;
      }
      return false;
    }
    if (hasTag(term, 'Adverb') || ['not', 'never', 'also', 'always', 'just', 'still'].includes(term.normal)) {
      continue;
    }
    const isNominal =
      hasTag(term, 'Noun') ||
      hasTag(term, 'Pronoun') ||
      ['me', 'him', 'her', 'us', 'them', 'you', 'it', 'she', 'he', 'they', 'we'].includes(term.normal);
    if (
      isNominal ||
      hasTag(term, 'Determiner') ||
      hasTag(term, 'Adjective') ||
      hasTag(term, 'Number')
    ) {
      sawObject = true;
      if (isNominal) sawNominalHead = true;
      continue;
    }
    return false;
  }
  return false;
}

function isMandativeContext(terms: Term[], verbIndex: number): boolean {
  const windowStart = Math.max(0, verbIndex - 8);
  const window = terms.slice(windowStart, verbIndex).map((term) => term.normal);
  const thatIndex = window.lastIndexOf('that');
  if (thatIndex < 0) return false;
  const governor = window.slice(0, thatIndex);
  const hasMandativeGovernor = governor.some((word) => {
    const normalized = baseFromPresent(word) ?? word;
    return MANDATIVE_VERBS.has(word) || MANDATIVE_VERBS.has(normalized) ||
      MANDATIVE_ADJECTIVES.has(word);
  });
  if (!hasMandativeGovernor) return false;
  // Only the first finite verb in the mandative "that"-clause is the
  // subjunctive target. A later verb in a nested relative clause
  // ("... essential that institutions adopts approaches which encourages")
  // belongs to that relative clause and must still undergo agreement.
  const clauseStart = windowStart + thatIndex + 1;
  for (let i = clauseStart; i < verbIndex; i++) {
    const term = terms[i];
    if (hasTag(term, 'Verb') || hasTag(term, 'Copula') || hasTag(term, 'PastTense')) {
      return false;
    }
  }
  return true;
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

/**
 * True when a bare verb at `offset` follows a list comma inside a "to + verb"
 * coordination ("to read the text, answer the questions, and ..."). Such a
 * verb is an infinitive conjunct, not a finite agreement target.
 */
function currentIsInInfinitiveList(sentenceText: string, offset: number): boolean {
  const before = sentenceText.slice(0, offset);
  const clauseStart = Math.max(
    before.lastIndexOf('.'),
    before.lastIndexOf(';'),
    before.lastIndexOf(':'),
    before.lastIndexOf('?'),
    before.lastIndexOf('!')
  );
  const clause = before.slice(clauseStart + 1);
  if (!/\bto\s+[a-z]+\b/i.test(clause)) return false;
  const lastComma = clause.lastIndexOf(',');
  if (lastComma < 0) return false;
  return clause.slice(lastComma + 1).trim() === '';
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
  // Negated auxiliaries never inflect for agreement: "cannot" must not become
  // "cannots", and "don't"/"doesn't" must not be re-inflected either.
  {
    const lower = term.text.toLowerCase();
    if (lower === 'cannot' || /n['\u2019]t$/.test(lower) || /^can['\u2019]?t$/.test(lower)) {
      return false;
    }
  }
  const previous = terms[index - 1];
  if (previous) {
    if (previous.normal === 'to') return false;
    // A verb directly after a preposition is a non-finite complement
    // ("for improve his writing", "by compare the results"), never a finite
    // agreement target.
    if (
      [
        'for', 'of', 'by', 'without', 'from', 'with', 'about', 'against',
        'through', 'during', 'despite', 'between', 'among', 'into', 'onto',
        'toward', 'towards', 'upon', 'via', 'per',
      ].includes(previous.normal)
    ) {
      return false;
    }
    if (MODALS.has(previous.normal)) return false;
    {
      const previousLower = previous.text.toLowerCase();
      if (
        previousLower === 'cannot' ||
        /n['\u2019]t$/.test(previousLower) ||
        /^can['\u2019]?t$/.test(previousLower)
      ) {
        return false;
      }
    }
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
      if (!/^[A-Za-z][A-Za-z'â€™]*$/.test(term.text)) continue;
      const { base, suffix } = splitPossessive(term.text);
      if (base.length < 3) continue;
      if (isProperNounAllowlisted(base)) continue;
      // Do not second-guess names: only lowercase words (or any capitalized
      // word whose lowercase form is a known typo) are checked. Capitalized
      // sentence-initial proper names ("Ali") are never spelling suggestions.
      const lower = base.toLowerCase();
      const knownTypo = COMMON_TYPOS[lower];
      if (!knownTypo && /^[A-Z]/.test(base)) continue;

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

      // Contraction suffixes ("don't", "couldn't") are not possessives and
      // must never be spelled as bare stems ("don" -> "donut").
      if (suffix && !/^['\u2019]s$/i.test(suffix)) continue;
      // A contraction whose apostrophe is not a trailing possessive marker
      // ("don't") is never an unknown single word.
      if (/['\u2019]/.test(base)) continue;

      // Curated overregularized irregular pasts ("bringed" -> "brought") own
      // the span ahead of generic nearest-word spelling suggestions.
      const overregularized = OVERREGULARIZED_PAST[lower];
      if (overregularized) {
        candidates.push({
          ruleId: 'TNS-IRREG-OVERREG-001',
          start: term.start,
          end: term.end,
          original: term.text,
          replacement: matchCase(base, overregularized) + suffix,
          confidence: 0.99,
          category: 'TNS',
          rationale: `Overregularized irregular past "${base}" takes the true irregular past "${overregularized}".`,
          provenance: 'Curated irregular-verb morphology (IRREGULAR_VERBS)',
        });
        continue;
      }

      if (base.length <= 2) continue;
      if (isRegularInflectionOfKnownWord(base)) continue;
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

/**
 * Past-time adverbials that make a base-form verb a past-tense form rather
 * than a present-tense agreement error ("Last week, the team conduct ...").
 */
const PAST_TIME_ADVERBIAL =
  /\b(?:yesterday|last\s+(?:night|week|month|year|decade|century|weekend|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|morning|afternoon|evening|spring|summer|autumn|fall|winter)|(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:day|week|month|year|decade)s?\s+ago|previously|formerly|in\s+(?:19|20)\d{2})\b/i;

/**
 * Definite past-time adverbials are incompatible with the present perfect:
 * "She has finished the report yesterday." Unlike "previously" or "recently",
 * these anchor the event to a finished past time.
 */
const DEFINITE_PAST_TIME =
  /\b(?:yesterday|last\s+(?:night|week|month|year|decade|century|weekend|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|morning|afternoon|evening|spring|summer|autumn|fall|winter)|(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:day|week|month|year|decade)s?\s+ago|in\s+(?:19|20)\d{2})\b/i;

const PAST_FRAME_SUBORDINATORS: ReadonlySet<string> = new Set([
  'that', 'which', 'who', 'whom', 'whose', 'because', 'although', 'though',
  'while', 'whereas', 'if', 'unless', 'when', 'whenever', 'where', 'since',
  'as', 'than', 'before', 'after', 'until', 'whether',
]);

/**
 * "After they corrected the labels, ...": an initial subordinate clause with a
 * past-tense verb establishes a past-time frame for the main clause.
 */
function hasPastInitialSubordinateClause(sentence: Sentence): boolean {
  const opening =
    /^\s*(?:After|Before|When|Once|As soon as|By the time|Until|Since|Whenever)\b/i;
  if (!opening.test(sentence.text)) return false;
  const commaIndex = sentence.text.indexOf(',');
  if (commaIndex < 0) return false;
  const head = sentence.terms.filter((term) => term.start - sentence.start < commaIndex);
  return head.some(
    (term) =>
      isPastTense(term) ||
      hasTag(term, 'PastTense') ||
      ['was', 'were', 'had', 'did'].includes(term.normal)
  );
}

function hasPastTimeFrame(sentence: Sentence, anchor?: number): boolean {
  if (anchor !== undefined) {
    const clause = clauseBoundsForAnchor(sentence.terms, sentence.start, sentence.end, anchor);
    const clauseText = sentence.text.slice(clause.start - sentence.start, clause.end - sentence.start);
    // An introductory adverbial ("Last week, the team conduct ...") is cut off
    // by clauseBoundsForAnchor's comma split but still sets the past frame.
    const introductoryPastAdverbial = new RegExp(
      `^\\s*${PAST_TIME_ADVERBIAL.source.replace(/^\^|\$$/g, '')}\\s*[,;]`,
      'i'
    ).test(sentence.text);
    return (
      PAST_TIME_ADVERBIAL.test(clauseText) ||
      introductoryPastAdverbial ||
      hasPastInitialSubordinateClause(sentence)
    );
  }
  return PAST_TIME_ADVERBIAL.test(sentence.text) || hasPastInitialSubordinateClause(sentence);
}

const PARTICIPLE_TO_PAST: Readonly<Record<string, string>> = (() => {
  const map: Record<string, string> = {};
  for (const [, forms] of Object.entries(IRREGULAR_VERBS)) {
    const participle = forms.participle.toLowerCase();
    const past = forms.past.toLowerCase();
    // Keep identity mappings too ("sent" -> "sent", "read" -> "read"). Without
    // them, "has sent" fell through to the regular -ed machinery and produced
    // the non-word "sented".
    map[participle] = past;
  }
  return map;
})();

const PARTICIPLE_FORMS: ReadonlySet<string> = (() => {
  const forms = new Set<string>();
  for (const [, inflections] of Object.entries(IRREGULAR_VERBS)) {
    forms.add(inflections.participle.toLowerCase());
  }
  return forms;
})();

function isParticipleLike(word: string): boolean {
  const lower = word.toLowerCase();
  return (
    PARTICIPLE_FORMS.has(lower) ||
    PARTICIPLE_TO_PAST[lower] !== undefined ||
    /^[a-z]+ed$/.test(lower)
  );
}

function addAgreementCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const AUXILIARIES_BEFORE_BASE = new Set([
    'do', 'does', 'did',
    'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
    "don't", "doesn't", "didn't", "can't", 'cannot', "couldn't", "won't",
    "wouldn't", "shouldn't", "mustn't", "isn't", "aren't", "wasn't", "weren't",
    "haven't", "hasn't", "hadn't",
  ]);

  for (const sentence of sentences) {
    if (sentence.text.trim().endsWith('?')) continue;

    for (let i = 0; i < sentence.terms.length; i++) {
      const term = sentence.terms[i];
      // A phrasal-verb particle ("waking up", "give in") is never the finite
      // agreement verb of the clause, even when the tagger offers a verb tag.
      if (hasTag(term, 'Particle')) continue;
      if (!isLikelyFiniteVerb(term, sentence.terms, i)) continue;
      if (isMandativeContext(sentence.terms, i)) continue;
      if (isSubjunctiveContext(sentence.terms, i)) continue;
      // "let her decide", "made the child clean", "saw him leave": the bare
      // infinitive after a causative/perception object does not agree with it.
      if (isBareInfinitiveComplement(sentence.terms, i)) continue;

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
      if (next === 'and' || next === 'or') continue;
      let coordinatedRelativeSubject: SubjectInfo | null = null;
      if (previous === 'and' || previous === 'or') {
        // "colleagues who work in different countries and comes from ...":
        // "and"/"or" coordinates two predicates in a relative clause.
        // Recover the subject of the earlier coordinated verb when that verb
        // is introduced by a subject relative pronoun. A noun joined to
        // another noun ("notes and plans") has no such earlier relative
        // predicate and is still skipped.
        let earlierVerbIndex = -1;
        for (let j = i - 2, steps = 0; j >= 0 && steps < 12; j--, steps++) {
          const candidate = sentence.terms[j];
          if (
            candidate.text === ',' ||
            /[.!?;:]/.test(candidate.text) ||
            /[.!?;:]/.test(candidate.post ?? '') ||
            ['but', 'so', 'yet', 'although', 'though', 'whereas'].includes(candidate.normal) ||
            ((candidate.normal === 'and' || candidate.normal === 'or') &&
              hasTag(candidate, 'Conjunction'))
          ) {
            break;
          }
          if (hasTag(candidate, 'Particle')) continue;
          if (isLikelyFiniteVerb(candidate, sentence.terms, j)) {
            earlierVerbIndex = j;
            break;
          }
        }
        if (earlierVerbIndex < 0) continue;
        let relativeIndex = earlierVerbIndex - 1;
        while (
          relativeIndex >= 0 &&
          (hasTag(sentence.terms[relativeIndex], 'Adverb') ||
            sentence.terms[relativeIndex].normal === 'not')
        ) {
          relativeIndex--;
        }
        const relative = sentence.terms[relativeIndex];
        if (
          !relative ||
          !RELATIVE_PRONOUNS.has(relative.normal) ||
          (relative.normal === 'that' &&
            !isRelativeThatPronoun(sentence.terms, relativeIndex))
        ) {
          continue;
        }
        coordinatedRelativeSubject = findSubject(sentence.terms, earlierVerbIndex);
        if (
          !coordinatedRelativeSubject ||
          coordinatedRelativeSubject.agreement === 'unknown'
        ) {
          continue;
        }
      }

      // "asked to read the text, answer the questions, and then write":
      // a bare verb after a list comma is a coordinated infinitive, not a
      // finite agreement verb. Commas are usually attached as `post` on the
      // preceding term rather than being a term of their own.
      const previousTerm = sentence.terms[i - 1];
      const followsListComma =
        previous === ',' || (previousTerm !== undefined && /,/.test(previousTerm.post ?? ''));
      if (followsListComma && currentIsInInfinitiveList(sentence.text, term.start - sentence.start)) {
        continue;
      }

      // "please review them": an imperative after "please" has no overt
      // subject; do not read a noun from the preceding clause as one.
      if (previous === 'please') continue;

      const subject =
        coordinatedRelativeSubject ?? findSubject(sentence.terms, i);
      if (!subject || subject.agreement === 'unknown') continue;
      // A measured amount is a single quantity before "a/an + noun":
      // "Ten years is a long time", "Fifty dollars is a fair price".
      if (
        ['is', 'was'].includes(term.normal) &&
        MEASURE_AMOUNT_NOUNS.has(subject.head.normal) &&
        ['a', 'an'].includes(sentence.terms[i + 1]?.normal ?? '')
      ) {
        continue;
      }
      // A quantified measure phrase also takes a singular verb without a
      // following "a/an": "Two hours is enough", "One and a half hours is
      // enough". Keep the singular verb when the subject phrase contains a
      // cardinal or "half".
      if (
        ['is', 'was'].includes(term.normal) &&
        MEASURE_AMOUNT_NOUNS.has(subject.head.normal)
      ) {
        const headIndex = sentence.terms.indexOf(subject.head);
        const measurePrefix = sentence.terms
          .slice(Math.max(0, headIndex - 4), headIndex)
          .map((t) => t.normal);
        const quantified = measurePrefix.some(
          (word) =>
            /^\d+$/.test(word) ||
            [
              'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
              'nine', 'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'forty',
              'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred',
              'thousand', 'million', 'half', 'couple', 'few', 'several',
            ].includes(word)
        );
        if (quantified) continue;
      }
      // Parenthetical citations ("(see Figure 2)") contain imperatives, not
      // finite agreement verbs. Do not read the matrix subject into them.
      {
        const prefix = sentence.text.slice(0, term.start - sentence.start);
        if (prefix.lastIndexOf('(') > prefix.lastIndexOf(')')) continue;
      }
      if (isKindOfQuantifiedAntecedent(sentence.terms, sentence.terms.indexOf(subject.head))) continue;
      // Collectives can take singular or plural agreement; never "correct" a
      // singular verb to a plural one just because the tagger guessed plural.
      // ("the team works" must not become "the team work".) Explicit plural
      // agreement elsewhere in the clause is left as written.
      if (
        (HUMAN_COLLECTIVES.has(subject.head.normal) ||
          INSTITUTIONAL_COLLECTIVES.has(subject.head.normal)) &&
        subject.agreement === 'non-third-singular'
      ) {
        continue;
      }
      // British English allows "the family/team ... their ... have". Do not
      // impose singular agreement when the clause already uses a plural
      // pronoun for a human collective.
      if (
        HUMAN_COLLECTIVES.has(subject.head.normal) &&
        /\b(their|they|them)\b/i.test(sentence.text)
      ) {
        continue;
      }
      // A human collective with an explicit plural finite verb ("The staff
      // are friendly", "the team have") is accepted British agreement, not a
      // singular-subject error. A bare base form ("The team conduct") is still
      // treated as an agreement slip and corrected.
      if (
        HUMAN_COLLECTIVES.has(subject.head.normal) &&
        ['are', 'were', 'have', 'do'].includes(term.normal)
      ) {
        continue;
      }

      // "like" as a preposition in a "the same/such + noun" comparison is not a
      // finite verb: "the same book like you" must not become "the same book
      // likes you". ("She likes him" is unaffected: there the verb is inflected.)
      if (
        term.normal === 'like' &&
        /\b(?:the\s+(?:very\s+)?same|such)\s+[a-z]+\s+$/i.test(
          sentence.text.slice(0, term.start - sentence.start)
        )
      ) {
        continue;
      }

      // A lexical verb reading directly before a past-tense verb is a noun
      // ("further research followed"), not a finite agreement verb: two
      // inflected finite verbs cannot be adjacent without an auxiliary.
      {
        const nextTerm = sentence.terms[i + 1];
        if (
          nextTerm &&
          !hasTag(term, 'Auxiliary') &&
          (hasTag(nextTerm, 'PastTense') || isPastTense(nextTerm))
        ) {
          continue;
        }
      }

      const current = verbAgreement(term);
      if (!current) continue;
      if (current.agreement === subject.agreement) continue;

      // "Fifty percent of the class are girls." A percentage of a collective
      // or group takes plural agreement when the predicate refers to the
      // members ("are girls"), so do not force singular agreement on the
      // quantified phrase.
      if (
        current.agreement === 'non-third-singular' &&
        subject.agreement === 'third-singular' &&
        /\b(?:percent|per\s+cent)\s+of\b/i.test(
          sentence.text.slice(0, term.start - sentence.start)
        )
      ) {
        continue;
      }

      // Zero-past homographs ("let", "set", "put", "hurt", ...) are valid
      // simple past forms with the same spelling as the base. "He hurt
      // himself", "She set the book on the table" and "The manager made me
      // rewrite it, and she let him leave" must not become present-tense
      // agreement edits. Without an overt present-time cue the form is
      // genuinely ambiguous, so leave it as written.
      if (ZERO_PAST_VERBS.has(term.normal)) {
        continue;
      }

      // A verb immediately after "so that" has no overt subject of its own:
      // "He ran fast so that catch the bus" is a malformed purpose clause, not
      // a third-person singular agreement error on the matrix subject "He".
      if (previous === 'that' && sentence.terms[i - 2]?.normal === 'so') {
        continue;
      }

      // A base form in a past-time frame is a past-tense verb, not a
      // present-tense agreement error ("Last week, the team conduct ..." or
      // "After they corrected the labels, the team conduct ..."). A relative
      // clause is the exception: after "who/which/that" the base form cannot
      // be a simple-past verb (the past would be an inflected form), so a
      // singular antecedent still requires agreement ("a professor who teach"
      // -> "who teaches" even in a past-time narrative).
      const subjectIndex = sentence.terms.indexOf(subject.head);
      const relativeClauseSubject = sentence.terms
        .slice(subjectIndex + 1, i)
        .some(
          (between, offset) =>
            RELATIVE_PRONOUNS.has(between.normal) &&
            (between.normal !== 'that' ||
              isRelativeThatPronoun(sentence.terms, subjectIndex + 1 + offset))
        );
      if (
        subject.agreement === 'third-singular' &&
        current.agreement === 'non-third-singular' &&
        // A past copula still inflects for number in a past-time frame
        // ("the information were inaccurate last week"); only base present
        // forms are ambiguous with the past narrative.
        !['was', 'were'].includes(term.normal) &&
        !relativeClauseSubject &&
        hasPastTimeFrame(sentence, term.start)
      ) {
        continue;
      }

      let target = agreeVerb(current.base, subject.agreement, subject.person);
      // Preserve the tense of the copula: "were" -> "was", not "is".
      // First-person singular "I" takes "was" (I was born in 1990), not
      // "were"; "we/you/they" and plural subjects take "were".
      if (current.base === 'be' && (term.normal === 'was' || term.normal === 'were')) {
        const takesWas =
          subject.agreement === 'third-singular' ||
          (subject.person === 'first' && subject.number === 'singular');
        target = takesWas ? 'was' : 'were';
      }
      if (!target) continue;
      // A fraction/partitive over a plural count noun ("Two-thirds of the
      // participants were women") takes plural agreement; generic singular SVA
      // must not revert it (EX-LOOP-001).
      const subjectPrefix = sentence.text.slice(0, term.start - sentence.start);
      if (
        /\b(?:two-thirds|one-third|three-quarters|one-quarter|half|most|some|all|none)\s+of\s+(?:the\s+)?[a-z]+s\s+$/i.test(
          subjectPrefix
        )
      ) {
        continue;
      }
      // "the only one of the <plural> who/that" is owned by
      // AGR-ONLY-ONE-OF-REL-SING-001; generic SVA must not revert it.
      if (/\bthe only one of\s+(?:the\s+[a-z]+s|them|us)\s+(?:who|that)\b/i.test(subjectPrefix)) {
        continue;
      }
      // "Your last engine run (the master test) scored ..." has a compound
      // noun head ("engine run"), not a singular subject + bare verb "run".
      if (
        COMPOUND_NOUN_VERB_HOMOGRAPHS.has(term.normal) &&
        /\b[a-z]+\s+$/i.test(subjectPrefix) &&
        /\b(?:scored|took|was|were|is|are|had|has|made|gave|showed|began|ended|lasted|failed|passed|ran|started|finished|happened)\b/i.test(
          sentence.text.slice(term.end - sentence.start)
        )
      ) {
        continue;
      }
      const replacement = matchCase(term.text, target);
      if (replacement === term.text) continue;

      const ruleId = subject.coordinated
        ? 'BC-SVA-COORD-001'
        : subject.agreement === 'non-third-singular'
        ? 'BC-SVA-PLURAL-001'
        : 'BC-SVA-SINGULAR-001';

      candidates.push(
        makeCandidate(
          ruleId,
          term,
          replacement,
          0.98,
          'AGR',
          `Subject "${subject.head.text}" requires the ${
            subject.agreement === 'third-singular' ? 'third-person singular' : 'base'
          } form; use "${target}" rather than "${term.text}".`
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
      // "Many teacher's work here" is a possessive/apostrophe error handled by
      // the pronoun/possessive families; naive pluralization would produce
      // "teacher'ses".
      if (/['\u2019]/.test(noun.text)) continue;
      if (/^[A-Z]/.test(noun.text) && j !== 0) continue;
      if (sentence.terms[j + 1]?.normal === 'of') continue;
      // A noun immediately followed by another noun is a compound modifier
      // ("several language courses", "many research findings"), not a count
      // noun to pluralize. Skip the head noun so "language" stays singular.
      {
        const nextTerm = sentence.terms[j + 1];
        if (
          nextTerm &&
          (hasTag(nextTerm, 'Noun') || hasTag(nextTerm, 'ProperNoun')) &&
          !hasTag(nextTerm, 'Pronoun')
        ) {
          continue;
        }
      }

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
      // "She gave me two advices" cannot become "two advice". A counted mass
      // noun needs a partitive: "two pieces of advice". Keep the quantifier
      // and rewrite the phrase so the result is grammatical.
      const termIndex = sentence.terms.indexOf(term);
      const quantifier = sentence.terms[termIndex - 1];
      const quantified =
        quantifier !== undefined &&
        (COUNT_QUANTIFIERS.has(quantifier.normal) || /^\d+$/.test(quantifier.normal));
      if (quantified) {
        const start = quantifier.start;
        const original = sentence.text.slice(
          start - sentence.start,
          term.end - sentence.start
        );
        candidates.push(
          makeTextCandidate(
            'BC-MASS-PLURAL-001',
            start,
            term.end,
            original,
            `${quantifier.text} pieces of ${singular}`,
            0.99,
            'NUM',
            `A counted mass noun takes a partitive: "${quantifier.text} pieces of ${singular}".`
          )
        );
        continue;
      }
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

    // Indefinite article + optional adjectives + mass-noun head:
    // "a new software" -> "new software". The mass noun must be the head; in
    // "a research study" it is attributive and the article is correct.
    for (let i = 0; i < sentence.terms.length; i++) {
      const article = sentence.terms[i];
      if (article.normal !== 'a' && article.normal !== 'an') continue;
      if (!hasTag(article, 'Determiner')) continue;
      // "a few information", "a little water": "a few"/"a little" are valid
      // quantity expressions. The countability of the head is fixed by
      // DET-FEW-LITTLE-001, not by deleting the article.
      const immediate = sentence.terms[i + 1];
      if (immediate && ['few', 'little'].includes(immediate.normal)) continue;
      let j = i + 1;
      while (j < sentence.terms.length && hasTag(sentence.terms[j], 'Adjective')) j++;
      if (j >= sentence.terms.length) continue;
      const noun = sentence.terms[j];
      if (!isMassNoun(noun.normal) || hasTag(noun, 'Plural')) continue;
      const next = sentence.terms[j + 1];
      if (next && hasTag(next, 'Noun')) continue;
      // "She made a research" is a light-verb collocation; the collocation
      // rule rewrites the whole phrase ("conducted research"). Do not delete
      // only the article and leave "made research".
      if (
        noun.normal === 'research' &&
        /\b(?:make|makes|made|making)\s+$/i.test(
          sentence.text.slice(0, article.start - sentence.start)
        )
      ) {
        continue;
      }
      const removeEnd = sentence.terms[i + 1]?.start ?? article.end;
      const original = sentence.text.slice(
        article.start - sentence.start,
        removeEnd - sentence.start
      );
      candidates.push(
        makeTextCandidate(
          'ART-MASS-001',
          article.start,
          removeEnd,
          original,
          '',
          0.98,
          'ART',
          `"${noun.text}" is uncountable, so the indefinite article is not used.`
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
      // A dash or a subordinator marks a predicative adjective ("though
      // preliminary"), and an adjective before a copula is a subject
      // complement ("preliminary was sound"); neither modifies a following
      // adjective and neither takes -ly.
      if (/[\u2014\u2013-]/.test(first.post ?? '')) continue;
      if (
        [
          'is', 'are', 'was', 'were', 'be', 'been', 'being',
          'seems', 'seemed', 'remains', 'remained', 'becomes', 'became',
        ].includes(second.normal)
      ) {
        continue;
      }
      const previous = sentence.terms[i - 1];
      if (
        previous &&
        [
          'though', 'although', 'however', 'whether', 'if', 'when', 'while',
          'because', 'since', 'as', 'unless', 'until',
        ].includes(previous.normal)
      ) {
        continue;
      }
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
          0.98,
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
        // Modals and auxiliaries cannot be turned into gerunds ("woulding").
        if (
          MODALS.has(verb.normal) ||
          [
            'be', 'have', 'do', 'is', 'are', 'was', 'were', 'am', 'been',
            'being', 'has', 'had', 'did', 'does', 'shall', 'will', 'can',
            'could', 'would', 'should', 'may', 'might', 'must',
          ].includes(verb.normal)
        ) {
          break;
        }
        // A subject between "and" and the verb means this is a new clause.
        if (
          sentence.terms
            .slice(j + 1, k)
            .some((term) => isNounLike(term) || hasTag(term, 'Determiner'))
        ) {
          break;
        }
        const replacement = toGerund(verb.normal);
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

  const NOMINAL_SUFFIX =
    /(?:tion|sion|ment|ance|ence|ity|ness|ship|ure|age|ism)$/i;
  const POSSESSIVE_NOUNS = new Set([
    'implementation', 'research', 'purpose', 'role', 'impact', 'effect',
    'structure', 'content', 'meaning', 'value', 'quality', 'design',
    'function', 'origin', 'history', 'future', 'development', 'growth',
    'success', 'failure', 'use', 'importance', 'scope', 'format',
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
      // "Its important that ..." / "Its clear whether ...": a predicate
      // adjective needs the contraction. "its important role" keeps the
      // possessive because the adjective modifies a following noun.
      if (!isContraction && hasTag(next, 'Adjective') && !hasTag(next, 'Noun')) {
        const afterAdjective = sentence.terms.slice(i + 2).find((candidate) => candidate.text.trim());
        const attributive =
          afterAdjective !== undefined &&
          hasTag(afterAdjective, 'Noun') &&
          !hasTag(afterAdjective, 'Verb') &&
          !hasTag(afterAdjective, 'Pronoun');
        if (!attributive) isContraction = true;
      }
      if (!isContraction) continue;

      const apostrophe = term.text.includes('â€™') ? 'â€™' : "'";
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

    // Reverse confusion: "it's implementation" is a possessive determiner.
    for (let i = 0; i < sentence.terms.length - 1; i++) {
      const term = sentence.terms[i];
      if (!/^it['\u2019]s$/i.test(term.text)) continue;
      const next = sentence.terms.slice(i + 1).find((candidate) => candidate.text.trim());
      if (!next || !hasTag(next, 'Noun') || hasTag(next, 'Gerund')) continue;
      if (DETERMINERS.has(next.normal) || CONTRACTION_FOLLOWERS.has(next.normal)) continue;
      if (!NOMINAL_SUFFIX.test(next.normal) && !POSSESSIVE_NOUNS.has(next.normal)) continue;
      candidates.push(
        makeCandidate(
          'BC-CONTRACTION-ITS-001',
          term,
          matchCase(term.text, 'its'),
          0.98,
          'WORD',
          `Before the noun "${next.text}", the possessive determiner "its" is required.`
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
        ruleId: entry.ruleId,
        start: match.index,
        end: match.index + original.length,
        original,
        replacement,
        confidence: entry.confidence,
        category: entry.category,
        rationale: entry.rationale,
        provenance: `IdiomOptima collocation lexicon (${entry.id})`,
      });
    }
  }

  return candidates;
}

function makeTextCandidate(
  ruleId: string,
  start: number,
  end: number,
  original: string,
  replacement: string,
  confidence: number,
  category: string,
  rationale: string,
  provenance = 'IdiomOptima broad-coverage rule family'
): CorrectionCandidate {
  return {
    ruleId,
    start,
    end,
    original,
    replacement,
    confidence,
    category,
    rationale,
    provenance,
  };
}

function hasVerbReading(word: string): boolean {
  if (!word || !/^[A-Za-z][A-Za-z-]*$/.test(word)) return false;
  return nlp(word).verbs().length > 0;
}

function simplePast(base: string): string {
  const lower = base.toLowerCase();
  const irregular = IRREGULAR_VERBS[lower];
  if (irregular) return irregular.past;
  if (lower.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/.test(lower)) return `${base.slice(0, -1)}ied`;
  if (/([b-df-hj-np-tv-z])\1$/.test(lower)) return `${base}ed`;
  return `${base}ed`;
}

/** Infinitival "to" + gerund or inflected verb -> base verb ("have to expressing" -> "have to express"). */
function addInfinitiveCandidates(
  text: string,
  sentences: Sentence[]
): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const TO_INFINITIVE =
    /\b(have|has|had|need|needs|needed|ought|used|going|want|wants|wanted|hope|hopes|hoped|plan|plans|planned|decide|decides|decided|try|tries|tried|begin|begins|began|start|starts|started|agree|agrees|agreed|refuse|refuses|refused|promise|promises|promised|expect|expects|expected|intend|intends|intended|fail|fails|failed|manage|manages|managed|prepare|prepares|prepared|tend|tends|tended|seem|seems|seemed|appear|appears|appeared|happen|happens|happened|choose|chooses|chose|continue|continues|continued|order)\s+to\s+([a-z]+ing)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = TO_INFINITIVE.exec(text)) !== null) {
    // "be used to expressing" is correct (adjectival "used to" + gerund),
    // including negated and past-tense forms.
    if (
      match[1].toLowerCase() === 'used' &&
      /(?:\b(?:am|is|are|was|were|be|been|get|got|getting)(?:\s+not)?|(?:isn['\u2019]t|aren['\u2019]t|wasn['\u2019]t|weren['\u2019]t))\s+$/i.test(
        text.slice(0, match.index)
      )
    ) {
      continue;
    }
    const base = baseFromGerund(match[2]);
    if (!base) continue;
    const replacement = `${match[1]} to ${base}`;
    candidates.push(
      makeTextCandidate(
        'TNS-TO-INF-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `The infinitival "to" requires the base verb "${base}", not the gerund "${match[2]}".`
      )
    );
  }

  // "easy to follows" / "difficult for participants to understands": the
  // infinitival "to" takes the base verb, never a third-person singular
  // present form. Use the POS-tagged token so a plural noun after
  // prepositional "to" ("to students", "to colleagues") is never touched.
  const PREPOSITIONAL_TO_GOVERNORS = new Set([
    'used', 'accustomed', 'opposed', 'prone', 'dedicated', 'committed',
    'prior', 'according', 'subject', 'due', 'owing', 'forward', 'object',
    'objects', 'objected', 'objecting', 'contribute', 'contributes',
    'contributed', 'contributing', 'addition', 'view', 'thanks', 'despite',
  ]);
  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 1; i < terms.length; i++) {
      const term = terms[i];
      if (terms[i - 1].normal !== 'to') continue;
      const beforeTo = terms[i - 2]?.normal ?? '';
      if (PREPOSITIONAL_TO_GOVERNORS.has(beforeTo)) continue;
      if (
        !hasTag(term, 'Verb') ||
        !hasTag(term, 'PresentTense') ||
        hasTag(term, 'Gerund') ||
        hasTag(term, 'PastTense') ||
        hasTag(term, 'Noun') ||
        hasTag(term, 'Plural')
      ) {
        continue;
      }
      const info = presentVerbInfo(term.normal);
      if (!info || info.agreement !== 'third-singular') continue;
      const replacement = matchCase(term.text, info.base);
      if (replacement === term.text) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-TO-INF-001',
          term.start,
          term.end,
          term.text,
          replacement,
          0.98,
          'TNS',
          `The infinitival "to" requires the base verb "${info.base}", not the third-person singular "${term.normal}".`
        )
      );
    }
  }
  return candidates;
}

/** Prepositional "to" + base verb -> gerund ("look forward to meet" -> "meeting"). */
function addPrepositionalToCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  // Only frames whose "to" is unambiguously prepositional. "Prior to",
  // "according to", "subject to" and "in addition to" are excluded because the
  // following word is very often a noun ("prior to change", "according to plan").
  const PREPOSITIONAL_TO =
    /\b(look(?:s|ed|ing)?\s+forward|object(?:s|ed|ing)?|dedicated|committed|contributed?|contributes|contributed|contributing|accustomed|opposed|prone|with\s+a\s+view)\s+to\s+([a-z]+)\b/gi;
  // Verbs that strongly prefer a verbal reading; if the following word is not
  // one of these, require an overt object/determiner so that a noun homograph
  // ("object to change") is left alone.
  const VERBAL_READING = new Set([
    'meet', 'see', 'hear', 'join', 'discuss', 'attend', 'receive', 'work',
    'travel', 'visit', 'learn', 'study', 'understand', 'participate',
    'contribute', 'collaborate', 'present', 'submit', 'publish', 'write',
    'read', 'speak', 'talk', 'help', 'improve', 'start', 'begin', 'continue',
    'use', 'make', 'do', 'get', 'go', 'come', 'take', 'give', 'share',
    'spend', 'celebrate', 'welcome', 'thank', 'provide',
  ]);
  let match: RegExpExecArray | null;
  while ((match = PREPOSITIONAL_TO.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    if (verb.endsWith('ing') || verb.length < 3) continue;
    if (!hasVerbReading(verb) && !VERBAL_READING.has(verb)) continue;
    if (!VERBAL_READING.has(verb)) {
      const after = text.slice(match.index + match[0].length);
      const hasObject =
        /^\s+(?:you|me|him|her|us|them|it|the|a|an|this|that|these|those|my|your|his|their|our|some|any)\b/i.test(
          after
        );
      if (!hasObject) continue;
    }
    const replacement = `${match[1]} to ${toGerund(verb)}`;
    candidates.push(
      makeTextCandidate(
        'PREP-TO-GERUND-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'PREP',
        `The "to" after "${match[1]}" is a preposition, so it takes the gerund "${toGerund(verb)}".`
      )
    );
  }
  return candidates;
}

/** Auxiliary + inflected main verb -> base verb ("do not supports" -> "do not support"). */
function addAuxiliaryBaseCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const AUX_BASE =
    /\b(do|does|did|don't|doesn't|didn't|can't|cannot|couldn't|won't|wouldn't|shouldn't|mustn't|needn't|can|could|will|would|shall|should|may|might|must)\s+(not\s+)?([a-z]+)\b/gi;
  let match: RegExpExecArray | null;
  const AUX_OR_COPULA = new Set([
    'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'do', 'does', 'did',
  ]);
  while ((match = AUX_BASE.exec(text)) !== null) {
    // Never re-inflect an auxiliary/copula as though it were a lexical main
    // verb ("What we need to do is compare..." must not become "do be").
    if (AUX_OR_COPULA.has(match[3].toLowerCase())) continue;
    const info = presentVerbInfo(match[3]);
    if (!info || info.agreement !== 'third-singular') continue;
    // In a declarative clause with an overt subject ("She can sings", "The
    // team will follows up"), the word after a modal is the main verb even
    // when its surface form is also a possible plural noun. At the start of a
    // question ("Can results be trusted?"), or after do/does/did ("We did
    // studies of the effect"), the following word may be a noun, so keep the
    // noun and question guards there.
    const before = text.slice(0, match.index).trimEnd();
    const hasSubjectBefore =
      /[A-Za-z0-9"')\]]$/.test(before) &&
      !/[.!?;:]$/.test(before) &&
      /\b[A-Za-z][A-Za-z'-]*\s+$/.test(text.slice(0, match.index));
    const isModalAux = !['do', 'does', 'did', "don't", "doesn't", "didn't"].includes(
      match[1].toLowerCase()
    );
    const allowInflectedAfterModal = isModalAux && hasSubjectBefore;
    // Without "not", the word may be a plural noun ("we did studies of ...").
    if (!match[2] && isCountPlural(match[3]) && !allowInflectedAfterModal) continue;
    // "do results matter": the word after the auxiliary is a subject, not a verb.
    if (!match[2] && !allowInflectedAfterModal) {
      const after = text.slice(match.index + match[0].length);
      const nextWord = after.match(/^\s+([A-Za-z][A-Za-z-]*)/)?.[1];
      if (nextWord && hasVerbReading(nextWord)) continue;
    }
    const replacement = `${match[1]} ${match[2] ?? ''}${info.base}`;
    candidates.push(
      makeTextCandidate(
        'TNS-AUX-BASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `The auxiliary "${match[1]}" requires the base verb "${info.base}", not "${match[3]}".`
      )
    );
  }

  // A modal takes a bare infinitive, never a gerund: "should receiving" ->
  // "should receive". "should be receiving" is progressive and does not match
  // because the word after the modal is "be".
  const AUX_GERUND =
    /\b(can|could|will|would|shall|should|may|might|must|can't|cannot|couldn't|won't|wouldn't|shouldn't|mustn't|needn't)\s+(not\s+)?([a-z]+ing)\b/gi;
  while ((match = AUX_GERUND.exec(text)) !== null) {
    const gerund = match[3].toLowerCase();
    const base = baseFromGerund(gerund);
    if (!base || base === gerund) continue;
    const replacement = `${match[1]} ${match[2] ?? ''}${base}`;
    candidates.push(
      makeTextCandidate(
        'TNS-AUX-BASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `The modal auxiliary "${match[1]}" requires the base verb "${base}", not the gerund "${match[3]}".`
      )
    );
  }

  // A modal perfect takes "have", never "had": "might had been" -> "might
  // have been". Plain past "had been" is untouched.
  const MODAL_HAD = /\b(can|could|will|would|shall|should|may|might|must)\s+(not\s+)?had\b/gi;
  while ((match = MODAL_HAD.exec(text)) !== null) {
    const replacement = `${match[1]} ${match[2] ?? ''}have`;
    candidates.push(
      makeTextCandidate(
        'TNS-AUX-BASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `The perfect after "${match[1]}" takes "have", not "had".`
      )
    );
  }

  // "may be have forgotten" -> "may have forgotten": after a modal, "be" is
  // spurious before perfect "have". "may be having" is untouched.
  const MODAL_BE_HAVE =
    /\b(can|could|will|would|shall|should|may|might|must)\s+(not\s+)?be\s+have\b/gi;
  while ((match = MODAL_BE_HAVE.exec(text)) !== null) {
    const replacement = `${match[1]} ${match[2] ?? ''}have`;
    candidates.push(
      makeTextCandidate(
        'TNS-AUX-BASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `After "${match[1]}", the perfect auxiliary "have" is not preceded by "be".`
      )
    );
  }
  return candidates;
}

const IRREGULAR_PAST_TO_PARTICIPLE = (() => {
  const map = new Map<string, string>();
  for (const [base, forms] of Object.entries(IRREGULAR_VERBS)) {
    const past = forms.past.toLowerCase();
    const participle = forms.participle.toLowerCase();
    if (past === participle || past === base) continue;
    map.set(past, participle);
  }
  return map;
})();

/**
 * "was wrote" -> "was written", "has went" -> "has gone". Only irregular verbs
 * whose simple-past and participle forms differ are touched, so "was read",
 * "was left" and "was made" stay intact.
 */
function addPassiveParticipleCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const AUX_PAST =
    /\b(is|are|am|was|were|be|been|being|has|have|had)\s+((?:not|already|just|never|also|recently|finally|still|often|always|only|ever)\s+)?([a-z]+)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = AUX_PAST.exec(text)) !== null) {
    const participle = IRREGULAR_PAST_TO_PARTICIPLE.get(match[3].toLowerCase());
    if (!participle) continue;
    const replacement = `${match[1]} ${match[2] ?? ''}${matchCase(match[3], participle)}`;
    candidates.push(
      makeTextCandidate(
        'TNS-AUX-PARTICIPLE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.99,
        'TNS',
        `The auxiliary "${match[1]}" takes the past participle "${participle}", not the simple past "${match[3]}".`
      )
    );
  }
  return candidates;
}

/**
 * "She has send three reminders" -> "She has sent three reminders". Perfect
 * auxiliaries take the past participle even when an irregular verb appears in
 * its present stem; only irregulars whose V3 differs from V1 are touched.
 */
function addPerfectBaseParticipleCandidates(
  text: string,
  sentences: Sentence[]
): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const IRREGULAR_V1_TO_V3 = new Map<string, string>();
  for (const [base, forms] of Object.entries(IRREGULAR_VERBS)) {
    const v1 = base.toLowerCase();
    const v3 = forms.participle.toLowerCase();
    if (v3 !== v1) IRREGULAR_V1_TO_V3.set(v1, v3);
  }
  const PERFECT_AUX = new Set(['has', 'have', 'had']);
  const AUX_OR_MODAL = new Set([
    'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'do', 'does', 'did', 'has', 'have', 'had',
    'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  ]);
  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      if (!PERFECT_AUX.has(terms[i].normal)) continue;
      let j = i + 1;
      while (
        j < terms.length &&
        ['not', 'never', 'also', 'still', 'just', 'already', 'ever'].includes(terms[j].normal)
      ) {
        j++;
      }
      const verb = terms[j];
      if (!verb) continue;
      if (
        hasTag(verb, 'PastTense') ||
        hasTag(verb, 'Participle') ||
        hasTag(verb, 'Passive') ||
        hasTag(verb, 'Gerund')
      ) {
        continue;
      }
      if (AUX_OR_MODAL.has(verb.normal)) continue;
      const participle = IRREGULAR_V1_TO_V3.get(verb.normal);
      if (!participle) continue;
      candidates.push(
        makeCandidate(
          'TNS-AUX-PARTICIPLE-001',
          verb,
          matchCase(verb.text, participle),
          0.99,
          'TNS',
          `The perfect auxiliary "${terms[i].text}" takes the past participle "${participle}", not "${verb.text}".`
        )
      );
    }
  }
  return candidates;
}

/**
 * Common base verbs that are also frequent predicate nominals or predicate
 * adjectives. "The issue is use." is a noun predicate and "You are always
 * welcome." is an adjective predicate, not a broken passive, so these are not
 * converted by the passive-base family. (Tags alone cannot distinguish them.)
 */
const PASSIVE_BASE_NOUN_GUARD: ReadonlySet<string> = new Set([
  'use', 'provide', 'message', 'stock', 'contract', 'cycle', 'wont',
  'welcome', 'fit', 'agree', 'need', 'lose', 'forget',
]);

/** Frequency adverbs that sit between a spurious "be" and a base verb. */
const FREQUENCY_ADVERBS: ReadonlySet<string> = new Set([
  'always', 'often', 'usually', 'sometimes', 'never', 'seldom', 'rarely',
  'frequently', 'normally', 'generally', 'constantly', 'continually',
  'regularly', 'occasionally',
]);

/**
 * Intransitive/activity verbs that cannot form a passive with "be": a base
 * form after am/is/are/was/were is a missing progressive participle instead
 * ("is work" -> "is working", "was go" -> "was going").
 */
const PROGRESSIVE_BE_BASE_VERBS: ReadonlySet<string> = new Set([
  'work', 'play', 'go', 'come', 'arrive', 'live', 'stay', 'wait', 'sleep',
  'sit', 'stand', 'run', 'walk', 'swim', 'travel', 'study', 'cry', 'laugh',
  'smile', 'listen', 'look', 'happen', 'occur', 'exist', 'rise', 'fall',
  'die', 'grow', 'seem', 'appear', 'remain', 'continue', 'talk', 'speak',
  'eat', 'drink', 'write', 'sing', 'dance', 'jump', 'fly', 'drive',
  'ride', 'climb', 'shop', 'cook', 'rest', 'relax', 'exercise', 'practice',
  'practise', 'suffer', 'struggle', 'succeed', 'fail', 'try', 'begin',
  'start', 'stop', 'finish', 'return', 'leave', 'enter', 'move', 'turn',
  'watch',
]);

/**
 * Verbs that may follow "be + frequency adverb" in a progressive frame
 * ("He is always lose his keys" -> "He is always losing his keys"). Predicate
 * adjectives that are also verb homographs ("welcome", "fit") are excluded.
 */
const FREQUENCY_BE_ACTION_VERBS: ReadonlySet<string> = new Set([
  'lose', 'forget', 'make', 'take', 'get', 'give', 'tell', 'say', 'ask',
  'use', 'need', 'want', 'like', 'love', 'hate', 'prefer', 'know', 'think',
  'believe', 'understand', 'remember', 'try', 'help', 'study', 'read',
  'write', 'eat', 'drink', 'buy', 'bring', 'send', 'put', 'keep', 'let',
  'begin', 'start', 'stop', 'watch', 'listen', 'speak', 'talk', 'walk',
  'run', 'swim', 'travel', 'visit', 'call', 'answer', 'change', 'choose',
  'decide', 'plan', 'hope', 'wish', 'feel', 'agree', 'refuse', 'accept',
  'promise', 'offer', 'suggest', 'recommend', 'consider', 'avoid', 'finish',
  'enjoy', 'mind',
]);

/** be + base verb -> be + past participle ("is submit" -> "is submitted"). */
function addPassiveBaseCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const BE_FORMS = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being']);
  const AUXILIARY_WORDS = new Set([
    'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'do', 'does', 'did', 'has', 'have', 'had',
    'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  ]);

  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      const aux = terms[i];
      if (!BE_FORMS.has(aux.normal)) continue;
      let j = i + 1;
      let frequencyAdverb = false;
      while (
        j < terms.length &&
        (terms[j].normal === 'not' ||
          hasTag(terms[j], 'Adverb') ||
          ['never', 'also', 'still', 'always'].includes(terms[j].normal))
      ) {
        if (FREQUENCY_ADVERBS.has(terms[j].normal)) frequencyAdverb = true;
        j++;
      }
      // "is always lose" is a frequency-adverb present-tense frame, not a
      // passive: the frequency-adverb family rewrites the whole span.
      if (frequencyAdverb) continue;
      const verb = terms[j];
      if (!verb) continue;
      if (hasTag(verb, 'PastTense') || hasTag(verb, 'Gerund') || hasTag(verb, 'Adjective')) continue;
      // A present-participle/gerund complement is never a base-form passive
      // error: "is going to work" is a correct progressive, not "is goinged".
      if (/ing$/.test(verb.normal)) continue;
      if (AUXILIARY_WORDS.has(verb.normal) || PASSIVE_BASE_NOUN_GUARD.has(verb.normal)) continue;
      const hasVerbTag = hasTag(verb, 'Verb');
      // A noun-only tag is accepted only in the infinitival passive frame
      // "to be revise", where a bare count noun cannot be a predicate nominal.
      if (!hasVerbTag) {
        const beforeAux = terms[i - 1];
        const passiveFrame =
          aux.normal === 'be' &&
          beforeAux !== undefined &&
          (beforeAux.normal === 'to' || MODALS.has(beforeAux.normal));
        if (!passiveFrame) continue;
        if (!hasVerbReading(verb.normal)) continue;
      }
      const info = presentVerbInfo(verb.text);
      if (!info || info.agreement !== 'non-third-singular') continue;
      // Intransitive/activity verbs take the progressive, not a passive:
      // "is work" -> "is working", "was go" -> "was going".
      if (PROGRESSIVE_BE_BASE_VERBS.has(info.base)) continue;
      const afterVerb = terms[j + 1];
      if (afterVerb && afterVerb.normal === 'of') continue;
      const participle = baseToPastParticiple(info.base);
      if (!participle || participle.toLowerCase() === verb.normal) continue;
      candidates.push(
        makeCandidate(
          'SYN-PASSIVE-BASE-001',
          verb,
          matchCase(verb.text, participle),
          0.98,
          'SYN',
          `The passive auxiliary "${aux.text}" takes the past participle "${participle}", not the base verb "${verb.text}".`
        )
      );
    }
  }
  return candidates;
}

/**
 * Missing progressive/frequency auxiliary frames:
 *   - "is work" / "was go" -> "is working" / "was going"
 *   - "is always lose" -> "is always losing"
 *   - "has working here" -> "has been working here"
 * Nominal participles ("has working conditions", "has writing experience")
 * are guarded by checking what follows the -ing form.
 */
function addProgressiveAuxiliaryCandidates(
  text: string,
  sentences: Sentence[]
): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const BE_FORMS = new Set(['am', 'is', 'are', 'was', 'were']);
  const PERFECT_AUX = new Set(['has', 'have', 'had']);
  const AUX_OR_MODAL_WORDS = new Set([
    'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'do', 'does', 'did', 'has', 'have', 'had',
    'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  ]);
  const ALLOWED_AFTER_PARTICIPLE = new Set([
    'here', 'there', 'for', 'since', 'at', 'in', 'on', 'with', 'all', 'every',
    'daily', 'now', 'today', 'lately', 'recently', 'long', 'much', 'hard',
    'well', 'outside', 'inside', 'home', 'abroad', 'together', 'alone',
    'again', 'still', 'always', 'often', 'already', 'yet', 'before', 'after',
    'when', 'while', 'because', 'as', 'to', 'from', 'until', 'till', 'during',
    'by', 'about', 'around', 'over', 'up', 'down', 'out', 'off', 'back',
    'away', 'early', 'late', 'and', 'but', 'or', 'so', 'very', 'too',
  ]);

  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      const aux = terms[i];

      // have/has/had + gerund -> have/has/had been + gerund.
      if (PERFECT_AUX.has(aux.normal)) {
        const gerund = terms[i + 1];
        if (!gerund || !/ing$/i.test(gerund.normal)) continue;
        if (!hasTag(gerund, 'Gerund') && !hasTag(gerund, 'Verb')) continue;
        const after = terms[i + 2];
        const afterOk =
          !after ||
          /^[.,;:!?]/.test(after.text) ||
          /[.,;:!?]$/.test(gerund.text) ||
          ALLOWED_AFTER_PARTICIPLE.has(after.normal);
        if (!afterOk) continue;
        const start = aux.start;
        const end = gerund.end;
        const original = text.slice(start, end);
        const replacement = `${aux.text} been ${gerund.text}`;
        candidates.push(
          makeTextCandidate(
            'TNS-PRESENT-PERFECT-PROGRESSIVE-001',
            start,
            end,
            original,
            replacement,
            0.99,
            'TNS',
            `The perfect progressive requires "been": "${replacement}".`
          )
        );
        continue;
      }

      if (!BE_FORMS.has(aux.normal)) continue;
      let j = i + 1;
      let frequency: Term | null = null;
      let hasNot = false;
      while (
        j < terms.length &&
        (terms[j].normal === 'not' ||
          hasTag(terms[j], 'Adverb') ||
          FREQUENCY_ADVERBS.has(terms[j].normal))
      ) {
        if (terms[j].normal === 'not') hasNot = true;
        if (FREQUENCY_ADVERBS.has(terms[j].normal)) frequency = terms[j];
        j++;
      }
      if (j >= terms.length) continue;
      const verb = terms[j];
      // A past-tense/participle surface form after "be" is a real passive
      // ("was read carefully"), never a missing progressive base.
      if (hasTag(verb, 'PastTense') || hasTag(verb, 'PastParticiple')) continue;
      const info = presentVerbInfo(verb.text);
      if (!info || info.agreement !== 'non-third-singular') continue;
      if (info.base !== verb.normal) continue;
      if (/ing$/i.test(verb.normal)) continue;
      if (AUX_OR_MODAL_WORDS.has(info.base)) continue;
      if (!PROGRESSIVE_BE_BASE_VERBS.has(info.base)) {
        // Frequency-adverb frame with a transitive/stative verb:
        // "He is always lose his keys" -> "He always loses his keys".
        const frequencyVerb =
          frequency !== null &&
          hasTag(verb, 'Verb') &&
          FREQUENCY_BE_ACTION_VERBS.has(info.base);
        if (!frequencyVerb) continue;
      }

      const start = aux.start;
      const end = verb.end;
      const original = text.slice(start, end);

      if (frequency) {
        // "He is always lose his keys" -> "He is always losing his keys".
        // A frequency adverb placed between "be" and the main verb keeps the
        // progressive frame: "is always losing", not "always loses".
        if (hasNot) continue;
        const replacement = `${text.slice(start, verb.start)}${matchCase(
          verb.text,
          toGerund(info.base)
        )}`;
        candidates.push(
          makeTextCandidate(
            'TNS-PRESENT-PERFECT-PROGRESSIVE-001',
            start,
            end,
            original,
            replacement,
            0.999,
            'TNS',
            `A frequency adverb inside a progressive frame keeps "be" and takes the -ing form: "${replacement}".`
          )
        );
        continue;
      }

      // "She is work in a bank" -> "She is working in a bank".
      const replacement = `${text.slice(start, verb.start)}${matchCase(
        verb.text,
        toGerund(info.base)
      )}`;
      candidates.push(
        makeTextCandidate(
          'TNS-PRESENT-PERFECT-PROGRESSIVE-001',
          start,
          end,
          original,
          replacement,
          0.999,
          'TNS',
          `The progressive of "${info.base}" takes the -ing form: "${replacement}".`
        )
      );
    }
  }
  return candidates;
}

/**
 * Subject-auxiliary agreement in direct questions. The ordinary agreement
 * family skips question sentences, so inverted auxiliaries need their own
 * pass: "Do he know ...?" -> "Does he know ...?", "does your parents" ->
 * "do your parents", "Has the students" -> "Have the students", "Is they" ->
 * "Are they".
 */
function addQuestionAgreementCandidates(
  text: string,
  sentences: Sentence[]
): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const QUESTION_AUX = new Set([
    'do', 'does', 'has', 'have', 'is', 'are', 'am', 'was', 'were',
  ]);
  const CLAUSE_JOINERS = new Set(['and', 'but', 'or', 'so', 'yet', 'then']);
  const PRONOUN_SUBJECTS: Record<
    string,
    { number: 'singular' | 'plural'; person: 'first' | 'second' | 'third' }
  > = {
    i: { number: 'singular', person: 'first' },
    you: { number: 'plural', person: 'second' },
    we: { number: 'plural', person: 'first' },
    they: { number: 'plural', person: 'third' },
    he: { number: 'singular', person: 'third' },
    she: { number: 'singular', person: 'third' },
    it: { number: 'singular', person: 'third' },
  };

  for (const sentence of sentences) {
    if (!sentence.text.trim().endsWith('?')) continue;
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      const aux = terms[i];
      if (!QUESTION_AUX.has(aux.normal)) continue;
      if (i > 0) {
        const previous = terms[i - 1];
        if (
          !CLAUSE_JOINERS.has(previous.normal) &&
          !/[.,;:!?]/.test(previous.text)
        ) {
          continue;
        }
      }
      const next = terms[i + 1];
      if (!next) continue;

      let number: 'singular' | 'plural' | null = null;
      let person: 'first' | 'second' | 'third' | null = null;
      let subjectEnd = next.end;

      if (hasTag(next, 'Pronoun') && !hasTag(next, 'Possessive')) {
        const info = PRONOUN_SUBJECTS[next.normal];
        if (!info) continue;
        number = info.number;
        person = info.person;
      } else {
        let lastNoun: Term | null = null;
        let k = i + 1;
        while (k < terms.length && k <= i + 6) {
          const term = terms[k];
          if (/^[.,;:!?]/.test(term.text)) break;
          if (hasTag(term, 'Possessive') || hasTag(term, 'Determiner')) {
            k++;
            continue;
          }
          if (hasTag(term, 'Adjective') || hasTag(term, 'Cardinal')) {
            k++;
            continue;
          }
          if (hasTag(term, 'Noun') && !hasTag(term, 'Verb')) {
            lastNoun = term;
            k++;
            continue;
          }
          break;
        }
        if (!lastNoun) continue;
        number =
          isPluralTerm(lastNoun) || IRREGULAR_PLURALS.has(lastNoun.normal)
            ? 'plural'
            : 'singular';
        person = 'third';
        subjectEnd = lastNoun.end;
      }
      if (!number || !person) continue;

      let expected: string | null = null;
      const lower = aux.normal;
      if (lower === 'do' || lower === 'does') {
        expected = number === 'plural' || person !== 'third' ? 'do' : 'does';
      } else if (lower === 'has' || lower === 'have') {
        expected = number === 'plural' || person !== 'third' ? 'have' : 'has';
      } else if (lower === 'is' || lower === 'are' || lower === 'am') {
        if (person === 'first' && number === 'singular') expected = 'am';
        else if (person === 'second' || number === 'plural') expected = 'are';
        else expected = 'is';
      } else if (lower === 'was' || lower === 'were') {
        expected = person === 'second' || number === 'plural' ? 'were' : 'was';
      }
      if (!expected || expected === lower) continue;

      const ruleId =
        ['does', 'has', 'is', 'was', 'am'].includes(expected)
          ? 'BC-SVA-SINGULAR-001'
          : 'BC-SVA-PLURAL-001';
      const start = aux.start;
      const end = subjectEnd;
      const original = text.slice(start, end);
      const replacement = `${matchCase(
        aux.text,
        expected
      )}${text.slice(aux.end, end)}`;
      candidates.push(
        makeTextCandidate(
          ruleId,
          start,
          end,
          original,
          replacement,
          0.99,
          'AGR',
          `The question subject takes "${expected}", not "${aux.text}".`
        )
      );
    }
  }
  return candidates;
}

/**
 * Reduced passive relative: "the results obtaining from the survey" ->
 * "the results obtained from the survey"; "the man arresting yesterday" ->
 * "the man arrested yesterday". Restricted to transitive verbs that take a
 * passive reading and to noun + -ing + adjunct frames, so clause-initial
 * gerund subjects and ordinary progressives are left alone.
 */
function addReducedParticipleCandidates(sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const REDUCED_PASSIVE_VERBS = new Set([
    'obtain', 'arrest', 'collect', 'gather', 'derive', 'base', 'produce',
    'publish', 'report', 'submit', 'prepare', 'design', 'develop', 'identify',
    'select', 'choose', 'analyze', 'analyse', 'evaluate', 'examine', 'test',
    'survey', 'interview', 'recruit', 'train', 'question', 'include',
    'involve', 'mention', 'describe', 'find', 'make', 'take', 'hold',
    'consider', 'discuss', 'investigate', 'use', 'write', 'create', 'build',
  ]);
  const ADJUNCT_AFTER = new Set([
    'from', 'by', 'in', 'at', 'on', 'with', 'for', 'to', 'about', 'over',
    'under', 'after', 'before', 'during', 'yesterday', 'today', 'tomorrow',
    'last', 'this', 'then', 'there', 'here', 'now', 'recently', 'earlier',
  ]);
  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 1; i < terms.length; i++) {
      const term = terms[i];
      if (!/ing$/i.test(term.normal)) continue;
      const prev = terms[i - 1];
      if (!prev || !isNounLike(prev) || hasTag(prev, 'Gerund') || hasTag(prev, 'Pronoun')) {
        continue;
      }
      const next = terms[i + 1];
      if (!next) continue;
      if (!ADJUNCT_AFTER.has(next.normal) && !/^[.,;!?]/.test(next.text)) continue;
      const base = baseFromGerund(term.normal);
      if (!base || !REDUCED_PASSIVE_VERBS.has(base)) continue;
      const participle = baseToPastParticiple(base);
      if (!participle || participle.toLowerCase() === term.normal) continue;
      candidates.push(
        makeCandidate(
          'SYN-PASSIVE-BASE-001',
          term,
          matchCase(term.text, participle),
          0.99,
          'SYN',
          `The reduced passive relative takes the past participle "${participle}", not the gerund "${term.text}".`
        )
      );
    }
  }
  return candidates;
}

/** Relative clause with an overt subject and a resumptive object pronoun. */
function addResumptiveCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const SUBJECT_PRONOUNS = new Set(['i', 'you', 'he', 'she', 'we', 'they']);
  const OBJECT_PRONOUNS = new Set(['me', 'you', 'him', 'her', 'it', 'us', 'them']);
  // A pronoun after a ditransitive verb may be an indirect object, not a
  // resumptive direct object: "the book that he gave me" is grammatical and
  // must not become "the book that he gave". Skip these verbs.
  const DITRANSITIVE_VERBS = new Set([
    'give', 'gives', 'gave', 'giving',
    'send', 'sends', 'sent', 'sending',
    'tell', 'tells', 'told', 'telling',
    'show', 'shows', 'showed', 'shown', 'showing',
    'offer', 'offers', 'offered', 'offering',
    'lend', 'lends', 'lent', 'lending',
    'teach', 'teaches', 'taught', 'teaching',
    'buy', 'buys', 'bought', 'buying',
    'bring', 'brings', 'brought', 'bringing',
    'pass', 'passes', 'passed', 'passing',
    'hand', 'hands', 'handed', 'handing',
    'promise', 'promises', 'promised', 'promising',
    'ask', 'asks', 'asked', 'asking',
    'cost', 'costs',
    'write', 'writes', 'wrote', 'written', 'writing',
    'read', 'reads', 'reading',
    'get', 'gets', 'got', 'gotten', 'getting',
    'make', 'makes', 'made', 'making',
    'leave', 'leaves', 'left', 'leaving',
    'find', 'finds', 'found', 'finding',
    'keep', 'keeps', 'kept', 'keeping',
    'call', 'calls', 'called', 'calling',
  ]);

  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      const relative = terms[i];
      if (!['who', 'whom', 'which', 'that'].includes(relative.normal)) continue;
      if (relative.normal === 'that' && !isRelativeThatPronoun(terms, i)) continue;
      const subject = terms[i + 1];
      if (!subject || !SUBJECT_PRONOUNS.has(subject.normal)) continue;
      let verbIndex = i + 2;
      while (verbIndex < terms.length && hasTag(terms[verbIndex], 'Adverb')) verbIndex++;
      const verb = terms[verbIndex];
      if (!verb) continue;
      if (!(hasTag(verb, 'Verb') || hasTag(verb, 'PastTense') || hasTag(verb, 'Copula'))) continue;
      const object = terms[verbIndex + 1];
      if (!object || !OBJECT_PRONOUNS.has(object.normal)) continue;
      if (!hasTag(object, 'Pronoun')) continue;
      const after = terms[verbIndex + 2];
      // "who I gave him the book" needs a different repair (preposition or
      // indirect-object restructuring), not simple deletion.
      if (after && (hasTag(after, 'Determiner') || hasTag(after, 'Noun'))) continue;
      // "He is the man who he called me": the verb already has the object
      // "me", so the relative pronoun "who" is the subject. The spurious
      // pronoun is "he", not "me": delete the resumptive subject to produce
      // "the man who called me". Restrict this subject-deletion reading to
      // "who": with "that"/"which" the relative pronoun may be the object
      // ("the book that he gave me"), where "he" is the real subject.
      if (relative.normal === 'who' && ['he', 'she', 'it'].includes(subject.normal)) {
        let subjectEnd = subject.end;
        if (text[subjectEnd] === ' ') subjectEnd++;
        candidates.push(
          makeTextCandidate(
            'SYN-RESUMPTIVE-001',
            subject.start,
            subjectEnd,
            text.slice(subject.start, subjectEnd),
            '',
            0.98,
            'SYN',
            `The subject pronoun "${subject.text}" duplicates the relative pronoun "${relative.text}" and must be deleted.`
          )
        );
        continue;
      }
      if (DITRANSITIVE_VERBS.has(verb.normal) && object.normal !== 'it') continue;
      let end = object.end;
      if (text[end] === ' ') end++;
      candidates.push(
        makeTextCandidate(
          'SYN-RESUMPTIVE-001',
          object.start,
          end,
          text.slice(object.start, end),
          '',
          0.98,
          'SYN',
          `The object pronoun "${object.text}" duplicates the relative pronoun "${relative.text}" and must be deleted.`
        )
      );
    }

    // Prepositional resumptive: "the woman who I spoke to her yesterday".
    for (let i = 0; i < terms.length; i++) {
      const relative = terms[i];
      if (!['who', 'whom', 'which', 'that'].includes(relative.normal)) continue;
      if (relative.normal === 'that' && !isRelativeThatPronoun(terms, i)) continue;
      const subject = terms[i + 1];
      if (!subject || !SUBJECT_PRONOUNS.has(subject.normal)) continue;
      let verbIndex = i + 2;
      while (verbIndex < terms.length && hasTag(terms[verbIndex], 'Adverb')) verbIndex++;
      const verb = terms[verbIndex];
      if (!verb || !(hasTag(verb, 'Verb') || hasTag(verb, 'PastTense') || hasTag(verb, 'Copula'))) {
        continue;
      }
      const preposition = terms[verbIndex + 1];
      if (!preposition || !hasTag(preposition, 'Preposition')) continue;
      const object = terms[verbIndex + 2];
      if (!object || !OBJECT_PRONOUNS.has(object.normal) || !hasTag(object, 'Pronoun')) continue;
      const after = terms[verbIndex + 3];
      if (after && (hasTag(after, 'Determiner') || (hasTag(after, 'Noun') && !hasTag(after, 'Adverb')))) {
        continue;
      }
      const start = text[object.start - 1] === ' ' ? object.start - 1 : object.start;
      const end = object.end;
      candidates.push(
        makeTextCandidate(
          'SYN-RESUMPTIVE-001',
          start,
          end,
          text.slice(start, end),
          '',
          0.98,
          'SYN',
          `The object pronoun "${object.text}" duplicates the relative pronoun "${relative.text}" after "${preposition.text}" and must be deleted.`
        )
      );
    }
  }
  return candidates;
}

/** Conditional mood and complement fixes. */
function addConditionalCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  // "If a researcher would have access" -> "If a researcher had access".
  const WOULD_HAVE = /\bif\b[^,.;!?]{1,70}?\bwould\s+have\b/gi;
  let match: RegExpExecArray | null;
  while ((match = WOULD_HAVE.exec(text)) !== null) {
    const replacement = match[0].replace(/\bwould\s+have$/i, 'had');
    candidates.push(
      makeTextCandidate(
        'COND-IF-WOULD-HAVE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'COND',
        'A hypothetical "if" clause uses the past simple ("had"), not "would have".'
      )
    );
  }

  // "If a researcher had access, the manuscript will ..." -> "would".
  // The apodosis stops at the next comma so a following clause (", and if he
  // will come tomorrow") is not dragged into the hypothetical.
  const IF_CLAUSE = /\bif\b([^,.;!?]{1,90}),\s*([^,.;!?]{0,120})/gi;
  while ((match = IF_CLAUSE.exec(text)) !== null) {
    if (!/\b(had|were|could)\b/i.test(match[1])) continue;
    if (!/\bwill\b/i.test(match[2])) continue;
    const commaInMatch = match[0].indexOf(',');
    if (commaInMatch < 0) continue;
    const tail = match[0].slice(commaInMatch + 1);
    const willInTail = tail.search(/\bwill\b/i);
    if (willInTail < 0) continue;
    const start = match.index + commaInMatch + 1 + willInTail;
    candidates.push(
      makeTextCandidate(
        'COND-APODOSIS-WILL-001',
        start,
        start + 4,
        match[0].slice(commaInMatch + 1 + willInTail, commaInMatch + 1 + willInTail + 4),
        'would',
        0.98,
        'COND',
        'A hypothetical condition takes "would" in the main clause, not "will".'
      )
    );
  }

  // "more likely accepted" -> "more likely to be accepted".
  const LIKELY_PARTICIPLE =
    /\b(likely|unlikely|able|unable)\s+([a-z]+(?:ed|en)|known|made|done|given|taken|seen|shown|found|written)\b/gi;
  while ((match = LIKELY_PARTICIPLE.exec(text)) !== null) {
    const replacement = `${match[1]} to be ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'VAL-LIKELY-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `"${match[1]}" is followed by a passive infinitive: "${match[1]} to be ${match[2]}".`
      )
    );
  }

  return candidates;
}

/** Double negatives and negative concord. */
function addNegationCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const NEGATIVE_WORD: Record<string, string> = {
    never: 'ever',
    no: 'any',
    nothing: 'anything',
    nobody: 'anybody',
    none: 'any',
    nowhere: 'anywhere',
  };
  const DOUBLE_NEG =
    /\b(?:(do|does|did|have|has|had|is|are|was|were)\s+not|(don'?t|doesn'?t|didn'?t|can'?t|cannot|couldn'?t|won'?t|wouldn'?t|shouldn'?t|haven'?t|hasn'?t|hadn'?t|isn'?t|aren'?t|wasn'?t|weren'?t))\s+(never|no|nothing|nobody|none|nowhere)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = DOUBLE_NEG.exec(text)) !== null) {
    const positive = NEGATIVE_WORD[match[3].toLowerCase()];
    if (!positive) continue;
    // Require an actual negative auxiliary. A bare "have/do/is" + "no" is the
    // ordinary determiner construction ("have no idea") and is not a double
    // negative.
    const auxiliary = match[1] ? `${match[1]} not` : match[2];
    const replacement = `${auxiliary} ${positive}`;
    candidates.push(
      makeTextCandidate(
        'BC-DOUBLE-NEG-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `Two negatives cancel: use "${positive}" after the negated auxiliary.`
      )
    );
  }

  const AUX_POSITIVE: Record<string, string> = {
    "can't": 'can',
    cannot: 'can',
    'can not': 'can',
    "couldn't": 'could',
    'could not': 'could',
    "won't": 'will',
    'will not': 'will',
    "wouldn't": 'would',
    'would not': 'would',
    "shouldn't": 'should',
    'should not': 'should',
    "doesn't": 'does',
    'does not': 'does',
    "don't": 'do',
    'do not': 'do',
    "didn't": 'did',
    'did not': 'did',
    "isn't": 'is',
    'is not': 'is',
    "aren't": 'are',
    'are not': 'are',
    "wasn't": 'was',
    'was not': 'was',
    "weren't": 'were',
    'were not': 'were',
  };
  const HARD_NEG =
    /\b(can't|cannot|can not|couldn't|could not|won't|will not|wouldn't|would not|shouldn't|should not|doesn't|does not|don't|do not|didn't|did not|isn't|is not|aren't|are not|wasn't|was not|weren't|were not)\s+(hardly|scarcely|barely)\b/gi;
  while ((match = HARD_NEG.exec(text)) !== null) {
    const positive = AUX_POSITIVE[match[1].toLowerCase()];
    if (!positive) continue;
    const replacement = `${positive} ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'BC-DOUBLE-NEG-002',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `"${match[1]} ... ${match[2]}" is a double negative; use "${positive} ${match[2]}".`
      )
    );
  }

  // "doesn't have no idea" -> "doesn't have any idea". The auxiliary and the
  // negative determiner are separated by "have", so the adjacency rule above
  // does not see them.
  const NEG_HAVE =
    /\b((?:do|does|did)(?:\s+not|n'?t))\s+have\s+(no|nothing|nobody|none|nowhere)\b/gi;
  while ((match = NEG_HAVE.exec(text)) !== null) {
    const positive = NEGATIVE_WORD[match[2].toLowerCase()];
    if (!positive) continue;
    const replacement = `${match[1]} have ${positive}`;
    candidates.push(
      makeTextCandidate(
        'BC-DOUBLE-NEG-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `"${match[1]} have ${match[2]}" is a double negative; use "${match[1]} have ${positive}".`
      )
    );
  }

  return candidates;
}

/** Verb valency / complement frames. */
function addValencyCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  // "she said me to read" -> "she told me to read".
  const SAID_OBJECT =
    /\b(said|says|say)\s+(me|him|her|us|them)\b(?=\s+(?:to|that|whether)\b)/gi;
  const SAY_TO_TELL: Record<string, string> = { said: 'told', says: 'tells', say: 'tell' };
  while ((match = SAID_OBJECT.exec(text)) !== null) {
    const replacement = `${SAY_TO_TELL[match[1].toLowerCase()]} ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'VAL-SAY-TELL-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `"Say" cannot take a personal object directly; use "${replacement}".`
      )
    );
  }

  // "suggested me to repeat" -> "suggested that I repeat".
  const SUGGEST_OBJECT =
    /\b(suggest|suggests|suggested|recommend|recommends|recommended)\s+(me|him|her|us|them|you)\s+to\s+([a-z]+)\b/gi;
  const OBJECT_SUBJECT: Record<string, string> = {
    me: 'I',
    him: 'he',
    her: 'she',
    us: 'we',
    them: 'they',
    you: 'you',
  };
  while ((match = SUGGEST_OBJECT.exec(text)) !== null) {
    const replacement = `${match[1]} that ${OBJECT_SUBJECT[match[2].toLowerCase()]} ${match[3]}`;
    candidates.push(
      makeTextCandidate(
        'VAL-SUGGEST-TO-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `"Suggest/recommend" take a "that" clause or a gerund, not an object + to-infinitive.`
      )
    );
  }

  // "asked me that whether" -> "asked me whether".
  const ASK_THAT_WHETHER =
    /\b(asked|asks|ask)\s+(me|him|her|us|them|you)\s+that\s+(whether|if)\b/gi;
  while ((match = ASK_THAT_WHETHER.exec(text)) !== null) {
    const replacement = `${match[1]} ${match[2]} ${match[3]}`;
    candidates.push(
      makeTextCandidate(
        'VAL-ASK-WHETHER-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `Reported questions use "${match[3]}" directly, without "that".`
      )
    );
  }

  // "enjoys to read" -> "enjoys reading".
  // Some common base verbs have no standalone verb reading in the tagger
  // ("open", "live", "compare"); accept them explicitly in this frame.
  const GERUND_COMPLEMENT_VERB_FALLBACK = new Set([
    'open', 'live', 'close', 'compare', 'postpone', 'cook', 'complete',
    'steal', 'write', 'read', 'speak', 'travel', 'buy', 'go', 'come',
    'see', 'say', 'eat', 'drink', 'play', 'study', 'work', 'wait',
  ]);
  const GERUND_VERBS =
    /\b(enjoy|enjoys|enjoyed|finish|finishes|finished|avoid|avoids|avoided|mind|minds|minded|imagine|imagines|imagined)\s+to\s+([a-z]+)\b/gi;
  while ((match = GERUND_VERBS.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    if (
      verb.endsWith('ing') ||
      (!hasVerbReading(verb) && !GERUND_COMPLEMENT_VERB_FALLBACK.has(verb))
    ) {
      continue;
    }
    const replacement = `${match[1]} ${toGerund(verb)}`;
    candidates.push(
      makeTextCandidate(
        'VAL-GERUND-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `"${match[1]}" takes a gerund complement: "${toGerund(verb)}".`
      )
    );
  }

  return candidates;
}

/** Lexical preposition frames (adjective/verb -> preposition). */
function addPrepositionFrameCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  for (const frame of PREPOSITION_FRAMES) {
    const pattern = new RegExp(frame.pattern.source, frame.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const replacement = frame.replacement.replace(/\$(\d)/g, (_, group: string) => {
        return match?.[Number(group)] ?? '';
      });
      if (!replacement || replacement === match[0]) continue;
      candidates.push(
        makeTextCandidate(
          frame.id,
          match.index,
          match.index + match[0].length,
          match[0],
          replacement,
          frame.confidence,
          'PREP',
          frame.rationale
        )
      );
    }
  }
  return candidates;
}

const ARTICLE_VOWEL_EXCEPTIONS = [
  'uni',
  'use',
  'usu',
  'uti',
  'ure',
  'eu',
  'ewe',
  'one',
  'once',
  'ufo',
  'uk',
  'us',
  'user',
  'union',
  'unit',
  'univ',
  'unique',
  'uniform',
  'unison',
  'unanim',
  'ubiq',
  'uran',
  'urinal',
  'utility',
  'utensil',
  'euro',
  'eulog',
  'euphem',
];

const ARTICLE_SILENT_H = ['hour', 'honest', 'honor', 'honour', 'heir', 'herb'];

/** Adjectives that require the definite article after a copula. */
const SUPERLATIVE_ADJECTIVES: ReadonlySet<string> = new Set([
  'best', 'worst', 'most', 'least', 'first', 'second', 'third', 'last',
  'next', 'only', 'same', 'main', 'principal', 'sole', 'furthest',
  'farthest', 'eldest', 'utmost', 'foremost', 'uppermost', 'top',
]);

/** Words ending in -est that are not superlative adjectives. */
const NON_SUPERLATIVE_EST: ReadonlySet<string> = new Set([
  'honest', 'modest', 'earnest', 'forest', 'interest', 'rest', 'test',
  'guest', 'request', 'contest', 'protest', 'suggest', 'digest', 'manifest',
  'harvest', 'arrest', 'molest', 'infest', 'detest', 'invest', 'behest',
  'tempest', 'conquest', 'priest', 'chest', 'west', 'nest', 'vest', 'zest',
  'quest', 'fest', 'lest', 'pest', 'jest', 'crest', 'wrest',
]);

function isSuperlativeAdjective(word: string): boolean {
  const lower = word.toLowerCase();
  if (SUPERLATIVE_ADJECTIVES.has(lower)) return true;
  if (NON_SUPERLATIVE_EST.has(lower)) return false;
  return /^[a-z]{3,}est$/.test(lower);
}

/** Plurals where "little" normally means small/young, not "few". */
const LITTLE_SIZE_NOUNS = new Set([
  'children', 'kids', 'boys', 'girls', 'babies', 'ones', 'things', 'dogs',
  'cats', 'feet', 'hands', 'eyes', 'birds', 'animals', 'houses', 'towns',
]);

function expectedIndefiniteArticle(word: string): 'a' | 'an' {
  const lower = word.toLowerCase();
  if (ARTICLE_SILENT_H.some((prefix) => lower.startsWith(prefix))) return 'an';
  if (ARTICLE_VOWEL_EXCEPTIONS.some((prefix) => lower.startsWith(prefix))) return 'a';
  return /^[aeiou]/.test(lower) ? 'an' : 'a';
}

/** Determiners, quantifiers, comparatives and articles. */
function nextTermAfter(sentences: Sentence[], offset: number): Term | null {
  let best: Term | null = null;
  for (const sentence of sentences) {
    for (const term of sentence.terms) {
      if (term.start < offset || !term.text.trim()) continue;
      if (!best || term.start < best.start) best = term;
    }
  }
  return best;
}

function addDeterminerCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  // "little errors" -> "few errors"; "less errors" -> "fewer errors".
  // "less errors" -> "fewer errors". "little + plural" is usually the size
  // adjective ("little children", "little errors" = small errors), so that
  // reading is only ever offered as a low-confidence suggestion.
  const LITTLE_PLURAL = /\b(little|less)\s+([a-z]+)\b/gi;
  while ((match = LITTLE_PLURAL.exec(text)) !== null) {
    const noun = match[2].toLowerCase();
    const isLittle = match[1].toLowerCase() === 'little';
    // "less noises" -> "less noise": uncountable use of a noun whose plural
    // normally looks countable. Keeps "less errors" -> "fewer errors".
    if (!isLittle && LESS_MASS_PLURALS[noun]) {
      const mass = LESS_MASS_PLURALS[noun];
      candidates.push(
        makeTextCandidate(
          'DET-FEW-LITTLE-001',
          match.index,
          match.index + match[0].length,
          match[0],
          `${match[1]} ${mass}`,
          0.98,
          'AGR',
          `"${match[1]}" with the uncountable noun "${mass}" takes the singular form.`
        )
      );
      continue;
    }
    if (!isCountPlural(match[2])) continue;
    if (isLittle) {
      if (LITTLE_SIZE_NOUNS.has(match[2].toLowerCase())) continue;
      // Require a quantity context; "little children played" is not a count.
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      if (!/\b(?:is|was|are|were|has|have|had|there)\s+$/i.test(before)) continue;
    }
    const expletive = isLittle && /\bthere\s+(?:is|was)\s+$/i.test(text.slice(Math.max(0, match.index - 24), match.index));
    const replacement = `${matchCase(match[1], isLittle ? 'few' : 'fewer')} ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'DET-FEW-LITTLE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        isLittle ? (expletive ? 0.98 : 0.72) : 0.98,
        'AGR',
        `"${match[2]}" is a count plural, so it takes "${replacement.split(' ')[0]}".`
      )
    );
  }

  // "few information" -> "little information": "few" modifies count plurals,
  // "little" modifies uncountable nouns.
  const FEW_MASS = /\b(few)\s+([a-z]+)\b/gi;
  while ((match = FEW_MASS.exec(text)) !== null) {
    if (!isMassNoun(match[2].toLowerCase())) continue;
    const replacement = `${matchCase(match[1], 'little')} ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'DET-FEW-LITTLE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `"${match[2]}" is uncountable, so it takes "little", not "few".`
      )
    );
  }

  // "There is several kinds" / "There was little errors" -> are / were.
  const THERE_EXPLETIVE =
    /\bThere\s+(is|was)\s+(?:a\s+|an\s+|(little|less|fewer|few|much)\s+)?([a-z]+)\b/gi;
  const PLURAL_QUANTIFIERS = new Set([
    'several', 'many', 'few', 'numerous', 'multiple', 'various', 'both',
  ]);
  while ((match = THERE_EXPLETIVE.exec(text)) !== null) {
    const quantifier = match[2]?.toLowerCase();
    const noun = match[3].toLowerCase();
    // "there was less noises" -> "there was less noise": the quantifier fix
    // singularizes the mass noun, so the copula stays singular.
    if (quantifier === 'less' && LESS_MASS_PLURALS[noun]) continue;
    if (!PLURAL_QUANTIFIERS.has(noun) && !isCountPlural(noun)) continue;
    // "There is a few water": "water" is a mass noun, so the quantifier fix
    // turns "few water" into "little water" and the copula must stay singular.
    if (/\ba\s+few\b/i.test(match[0])) {
      const nextWord = text
        .slice(match.index + match[0].length)
        .match(/^\s+([a-z]+)\b/i)?.[1];
      if (nextWord && isMassNoun(nextWord)) continue;
    }
    const replacement = match[1].toLowerCase() === 'was' ? 'were' : 'are';
    // Target only the copula so this edit can coexist with the quantifier fix
    // ("little errors" -> "few errors") in the same clause.
    const copulaOffset = match[0].search(/\b(is|was)\b/i);
    if (copulaOffset < 0) continue;
    const start = match.index + copulaOffset;
    candidates.push(
      makeTextCandidate(
        'AGR-THERE-EXPL-001',
        start,
        start + match[1].length,
        match[1],
        replacement,
        0.98,
        'AGR',
        `The expletive "there" agrees with the plural complement "${noun}".`
      )
    );
  }

  // Lexical expletive verbs: "There remains many questions" -> "There remain
  // many questions". Only a plural complement triggers the plural verb;
  // singular and mass complements ("There remains little evidence") stay put.
  const THERE_LEXICAL =
    /\bThere\s+(remains|exists|seems|appears)\s+(?:(many|several|few|numerous|multiple|various|both)\s+)?([a-z]+)\b/gi;
  const LEXICAL_EXPLETIVE_BASE: Record<string, string> = {
    remains: 'remain',
    exists: 'exist',
    seems: 'seem',
    appears: 'appear',
  };
  while ((match = THERE_LEXICAL.exec(text)) !== null) {
    const verb = match[1];
    const complement = match[3].toLowerCase();
    const pluralComplement =
      isCountPlural(complement) ||
      IRREGULAR_PLURALS.has(complement) ||
      SINGULAR_LOOKING_PLURALS.has(complement);
    if (!pluralComplement || isMassNoun(complement)) continue;
    const base = LEXICAL_EXPLETIVE_BASE[verb.toLowerCase()];
    if (!base) continue;
    const verbOffset = match[0].indexOf(verb);
    const start = match.index + verbOffset;
    candidates.push(
      makeTextCandidate(
        'AGR-THERE-EXPL-001',
        start,
        start + verb.length,
        verb,
        matchCase(verb, base),
        0.98,
        'AGR',
        `The expletive "there" agrees with the plural complement "${complement}": "${base}", not "${verb}".`
      )
    );
  }

  // Double comparative / superlative: "more better", "most biggest".
  const COMPARATIVES =
    'better|worse|bigger|smaller|higher|lower|faster|slower|easier|harder|greater|less|fewer|older|younger|longer|shorter|stronger|weaker|larger|simpler|richer|poorer|earlier|later|closer|further|farther|cheaper|safer|quicker|softer|warmer|colder|darker|lighter|deeper|wider|busier|happier|healthier|wealthier|heavier|nearer|tighter|cleaner|clearer|brighter|fairer|sharper|rougher|smoother|sweeter';
  const SUPERLATIVES =
    'best|worst|biggest|smallest|highest|lowest|fastest|slowest|easiest|hardest|greatest|oldest|youngest|longest|shortest|strongest|weakest|largest|simplest|richest|poorest|earliest|latest|closest|furthest|farthest|cheapest|safest|quickest|softest|warmest|coldest|darkest|lightest|deepest|widest|busiest|happiest|healthiest|wealthiest|heaviest|nearest|tightest|cleanest|clearest|brightest|fairest|sharpest|roughest|smoothest|sweetest';
  const DOUBLE_COMPARATIVE = new RegExp(
    `\\b(more|most|less)\\s+(${COMPARATIVES}|${SUPERLATIVES})\\b`,
    'gi'
  );
  while ((match = DOUBLE_COMPARATIVE.exec(text)) !== null) {
    // "more" + comparative is always wrong; "most" + comparative/superlative
    // is wrong; "less" + comparative ("less cheaper") is a double comparative.
    const degree = match[1].toLowerCase();
    candidates.push(
      makeTextCandidate(
        'DET-DOUBLE-COMP-001',
        match.index,
        match.index + match[0].length,
        match[0],
        match[2],
        0.99,
        'AGR',
        `"${match[2]}" is already ${
          degree === 'most' || SUPERLATIVES.split('|').includes(match[2].toLowerCase())
            ? 'superlative'
            : 'comparative'
        }; remove "${match[1]}".`
      )
    );
  }

  // Morphological double comparatives beyond the closed table above:
  // "more taller" -> "taller", "most biggest" -> "biggest".
  for (const sentence of sentences) {
    for (let i = 0; i < sentence.terms.length - 1; i++) {
      const degree = sentence.terms[i];
      if (!['more', 'most', 'less'].includes(degree.normal)) continue;
      const adjective = sentence.terms[i + 1];
      const isDegreeAdjective =
        hasTag(adjective, 'Comparative') || hasTag(adjective, 'Superlative');
      if (!isDegreeAdjective) continue;
      const original = sentence.text.slice(
        degree.start - sentence.start,
        adjective.end - sentence.start
      );
      candidates.push(
        makeTextCandidate(
          'DET-DOUBLE-COMP-001',
          degree.start,
          adjective.end,
          original,
          adjective.text,
          0.99,
          'AGR',
          `"${adjective.text}" is already inflected for degree; remove "${degree.text}".`
        )
      );
    }
  }

  // "less accurate then it claims" -> "than".
  const THEN_THAN =
    /\b(more|less|fewer|better|worse|other|rather|greater|smaller|larger|higher|lower|older|younger|faster|slower|longer|shorter|stronger|weaker|richer|poorer|earlier|later|closer|further|farther)\b([^.;!?,]{0,90}?)\bthen\b/gi;
  while ((match = THEN_THAN.exec(text)) !== null) {
    if (/\band\b/i.test(match[2])) continue;
    const thenOffset = match[0].search(/\bthen\b/i);
    if (thenOffset < 0) continue;
    const start = match.index + thenOffset;
    candidates.push(
      makeTextCandidate(
        'DET-THAN-001',
        start,
        start + 4,
        match[0].slice(thenOffset, thenOffset + 4),
        'than',
        0.98,
        'AGR',
        'A comparison uses "than", not the time adverb "then".'
      )
    );
  }

  // "as quicker as" -> "as quickly as" (as ... as takes the positive form).
  const AS_COMPARATIVE =
    /\bas\s+(quicker|faster|slower|better|worse|easier|harder|stronger|weaker|higher|lower|longer|shorter|older|younger|earlier|later|closer|farther|further)\s+as\b/gi;
  const POSITIVE_FORM: Record<string, string> = {
    quicker: 'quickly',
    faster: 'fast',
    slower: 'slowly',
    better: 'well',
    worse: 'badly',
    easier: 'easily',
    harder: 'hard',
    stronger: 'strongly',
    weaker: 'weakly',
    higher: 'high',
    lower: 'low',
    longer: 'long',
    shorter: 'short',
    older: 'old',
    younger: 'young',
    earlier: 'early',
    later: 'late',
    closer: 'close',
    farther: 'far',
    further: 'far',
  };
  while ((match = AS_COMPARATIVE.exec(text)) !== null) {
    const positive = POSITIVE_FORM[match[1].toLowerCase()];
    if (!positive) continue;
    const replacement = `as ${positive} as`;
    candidates.push(
      makeTextCandidate(
        'DET-AS-COMPARATIVE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `The "as ... as" construction takes the positive form "${positive}", not the comparative "${match[1]}".`
      )
    );
  }

  // Indefinite article before an uncountable noun: "a software" -> "software".
  const MASS_ARTICLE = /\b(a|an)\s+([A-Za-z][A-Za-z-]*)\b/g;
  while ((match = MASS_ARTICLE.exec(text)) !== null) {
    const word = match[2];
    if (!isMassNoun(word.toLowerCase())) continue;
    // "She made a research": the light-verb collocation owns the whole phrase
    // and rewrites it to "conducted research". Deleting just the article would
    // leave the non-idiomatic "made research".
    if (
      word.toLowerCase() === 'research' &&
      /\b(?:make|makes|made|making)\s+$/i.test(text.slice(0, match.index))
    ) {
      continue;
    }
    // "a software engineer", "a data scientist", "a research paper": the mass
    // noun is attributive, not the head, so the article belongs to the
    // following count noun and must stay.
    const follower = nextTermAfter(sentences, match.index + match[0].length);
    if (
      follower &&
      /^[A-Za-z]/.test(follower.text) &&
      hasTag(follower, 'Noun') &&
      !hasTag(follower, 'Verb')
    ) {
      continue;
    }
    const replacement = /^[A-Z]/.test(match[1])
      ? `${word.charAt(0).toUpperCase()}${word.slice(1)}`
      : word;
    candidates.push(
      makeTextCandidate(
        'ART-MASS-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'ART',
        `"${word}" is uncountable, so it does not take the indefinite article.`
      )
    );
  }

  // Indefinite article by sound: "a editor" -> "an editor".
  const INDEFINITE = /\b(a|an)\s+([A-Za-z][A-Za-z-]*)/g;
  while ((match = INDEFINITE.exec(text)) !== null) {
    const word = match[2];
    // Skip acronyms, numbers and hyphenated technical compounds.
    if (/[A-Z].*[A-Z]/.test(word) || /\d/.test(word) || word.includes('-')) continue;
    // Uncountable nouns are handled by ART-MASS-001 (delete the article),
    // never by a/an sound selection ("an equipment" is still wrong).
    if (isMassNoun(word.toLowerCase())) continue;
    const expected = expectedIndefiniteArticle(word);
    const current = match[1].toLowerCase();
    if (expected === current) continue;
    const replacement =
      match[1] === 'A' ? (expected === 'an' ? 'An' : 'A')
      : match[1] === 'AN' ? (expected === 'an' ? 'AN' : 'A')
      : expected;
    candidates.push(
      makeTextCandidate(
        'ART-A-AN-001',
        match.index,
        match.index + match[1].length,
        match[1],
        replacement,
        0.98,
        'ART',
        `"${word}" begins with a ${expected === 'an' ? 'vowel sound' : 'consonant sound'}, so use "${replacement}".`
      )
    );
  }

  return candidates;
}

/** Pronoun case, relative pronoun selection and collective-noun pronouns. */
function addPronounAndRelativeCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  // "Whom do you think wrote ..." -> "Who" (subject of the embedded clause).
  const WHOM_SUBJECT =
    /\bWhom\b(?=\s+(?:do|does|did)\s+(?:you|we|they|he|she)\s+(?:think|believe|say|suppose|imagine)\b)/gi;
  while ((match = WHOM_SUBJECT.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'AGR-PRON-CASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        'Who',
        0.98,
        'AGR',
        '"Who" is the subject of the embedded verb ("wrote"), so the subjective case is required.'
      )
    );
  }

  // Non-person antecedent + "who" -> "which/that". Collective/institutional
  // nouns are handled separately below: British English often treats them as
  // people ("the committee, who met ..."), so those changes stay suggestions.
  const THING_ANTECEDENTS =
    'revelation|study|research|report|book|theory|approach|method|result|finding|idea|concept|process|system|data|evidence|argument|conclusion|problem|issue|factor|reason|effect|change|development|analysis|experiment|project|policy|decision|institution|university|department|article|paper|document|model';
  const THING_WHO = new RegExp(
    `\\b(${THING_ANTECEDENTS})\\b(\\s*,\\s*|\\s+)who\\b`,
    'gi'
  );
  while ((match = THING_WHO.exec(text)) !== null) {
    const relative = match[2].includes(',') ? 'which' : 'that';
    candidates.push(
      makeTextCandidate(
        'REL-PRON-THING-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]}${match[2]}${relative}`,
        0.98,
        'SYN',
        `"${match[1]}" is not a person; the relative pronoun should be "${relative}".`
      )
    );
  }

  const COLLECTIVE_ANTECEDENTS = [...INSTITUTIONAL_COLLECTIVES, ...HUMAN_COLLECTIVES].join('|');
  const COLLECTIVE_WHO = new RegExp(
    `\\b(${COLLECTIVE_ANTECEDENTS})\\b(\\s*,\\s*|\\s+)who\\b`,
    'gi'
  );
  while ((match = COLLECTIVE_WHO.exec(text)) !== null) {
    const institutional = INSTITUTIONAL_COLLECTIVES.has(match[1].toLowerCase());
    const relative = match[2].includes(',') ? 'which' : 'that';
    candidates.push(
      makeTextCandidate(
        'REL-PRON-COLLECTIVE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]}${match[2]}${relative}`,
        institutional ? 0.98 : 0.90,
        'SYN',
        institutional
          ? `"${match[1]}" is an institution; the relative pronoun should be "${relative}".`
          : `"${match[1]}" is a collective noun; "${relative}" is the neutral form (British usage often allows "who").`
      )
    );
  }

  // Collective noun + plural possessive -> singular. Only the possessive is
  // changed: subject "they" after a collective usually refers to its members
  // and is standard in British English. Institutional collectives auto-apply
  // under the neutral/US default; human collectives stay suggestions.
  const COLLECTIVE = new RegExp(
    `\\b(${COLLECTIVE_ANTECEDENTS})\\b([^.;!?]{0,80}?)\\b(their)\\b`,
    'gi'
  );
  while ((match = COLLECTIVE.exec(text)) !== null) {
    const institutional = INSTITUTIONAL_COLLECTIVES.has(match[1].toLowerCase());
    const replacement = 'its';
    const pronounOffset = match[0].toLowerCase().lastIndexOf(match[3].toLowerCase());
    if (pronounOffset < 0) continue;
    const start = match.index + pronounOffset;
    candidates.push(
      makeTextCandidate(
        'AGR-COLLECTIVE-PRON-001',
        start,
        start + match[3].length,
        match[3],
        replacement,
        institutional ? 0.98 : 0.88,
        'AGR',
        institutional
          ? `The institutional collective "${match[1]}" is singular in this clause; use "${replacement}".`
          : `The collective noun "${match[1]}" can take "${replacement}" in US/neutral usage; British usage often allows "their".`
      )
    );
  }

  return candidates;
}

/** Possessive marking for irregular plurals and person + object compounds. */
function addPossessiveFamilyCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  const IRREGULAR_POSSESSIVE = /\b(childrens|mens|womens)(?=\s+[a-z])/gi;
  while ((match = IRREGULAR_POSSESSIVE.exec(text)) !== null) {
    const replacement = match[1].replace(/s$/i, "'s");
    candidates.push(
      makeTextCandidate(
        'WORD-POSS-IRREGULAR-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.99,
        'WORD',
        `"${match[1]}" needs a possessive apostrophe: "${replacement}".`
      )
    );
  }

  // "childs" is only a possessive when it modifies a following noun; as a
  // plural subject ("The childs play outside") it is the irregular plural
  // "children", never "child's".
  const CHILDS_POSSESSIVE = /\b(childs)\s+(book|books|desk|toy|toys|bag|room|house|car|bicycle|bike|teacher|mother|father|parent|parents|friend|friends|dog|cat|coat|jacket|lunch|homework|paper|report|name|idea|opinion|ball|game|clothes|shoes|story|stories|photo|picture)\b/gi;
  while ((match = CHILDS_POSSESSIVE.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'WORD-POSS-IRREGULAR-001',
        match.index,
        match.index + match[1].length,
        match[1],
        "child's",
        0.99,
        'WORD',
        `"${match[1]}" before "${match[2]}" needs a possessive apostrophe: "child's".`
      )
    );
  }

  const CHILDS_PLURAL_PREDICATE =
    /\bchilds\s+(?:play|plays|are|were|have|has|had|do|does|did|can|could|will|would|should|must|go|goes|went|walk|walked|run|ran|sit|sat|stand|stood|live|lived|need|needed|want|wanted|like|liked|watch|watched|eat|ate|sleep|slept|read|study|studied|learn|learned|speak|spoke|cry|cried|laugh|laughed|stay|stayed)\b/gi;
  while ((match = CHILDS_PLURAL_PREDICATE.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'NUM-IRREG-PLURAL-CHILDREN-001',
        match.index,
        match.index + match[0].split(/\s/)[0].length,
        match[0].split(/\s/)[0],
        /^[A-Z]/.test(match[0]) ? 'Children' : 'children',
        0.99,
        'NUM',
        'The irregular plural of "child" is "children", not "childs".'
      )
    );
  }

  const IN_LAW_POSSESSIVE =
    /\b((?:sister|brother|mother|father|son|daughter)s?-in-law)\s+(desk|book|books|office|car|house|home|room|name|report|paper|computer|phone|key|bag|coat|opinion|idea|work)\b/gi;
  while ((match = IN_LAW_POSSESSIVE.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'WORD-POSS-COMPOUND-002',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]}'s ${match[2]}`,
        0.98,
        'WORD',
        `"${match[1]} ${match[2]}" is a possessive compound: "${match[1]}'s ${match[2]}".`
      )
    );
  }

  const PERSON_OBJECT =
    /\b(teacher|student|doctor|author|writer|editor|researcher|scientist|manager|employee|parent|child|friend|colleague|driver|player|artist|actor|nurse|engineer|lawyer|farmer|worker|reader|user|member|patient|guest|host|customer|volunteer)\s+(desk|book|books|office|car|house|home|room|name|report|paper|computer|phone|key|bag|coat|opinion|idea|work)\b/gi;
  while ((match = PERSON_OBJECT.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'WORD-POSS-COMPOUND-002',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]}'s ${match[2]}`,
        0.98,
        'WORD',
        `"${match[1]} ${match[2]}" is a possessive compound: "${match[1]}'s ${match[2]}".`
      )
    );
  }

  // Nonstandard "their selfs" -> "themselves" (and parallel persons).
  const SELF_PLURAL: Readonly<Record<string, string>> = {
    their: 'themselves',
    our: 'ourselves',
    your: 'yourselves',
  };
  const SELF_PLURAL_RX = /\b(their|our|your)\s+selfs\b/gi;
  while ((match = SELF_PLURAL_RX.exec(text)) !== null) {
    const target = SELF_PLURAL[match[1].toLowerCase()];
    if (!target) continue;
    candidates.push(
      makeTextCandidate(
        'PRON-REFLEXIVE-SELF-001',
        match.index,
        match.index + match[0].length,
        match[0],
        matchCase(match[1], target),
        0.98,
        'PRON',
        `The plural reflexive pronoun is "${target}", not "${match[1]} selfs".`
      )
    );
  }

  return candidates;
}

/** Sentence-structure families: fragments, comma splices, parallelism, dangling modifiers. */
function addStructureCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  // "The reason ... is because" -> "is that".
  const REASON_BECAUSE =
    /\b(reason|explanation)\b([^.;!?]{0,50}?)\bis because\b/gi;
  while ((match = REASON_BECAUSE.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'SYN-REASON-BECAUSE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]}${match[2]}is that`,
        0.98,
        'SYN',
        '"The reason ... is that", not "is because".'
      )
    );
  }

  // Comma splice: finite clause + comma + pronoun + finite verb. Only when the
  // clause before the comma is substantial (not an introductory "and second,")
  // and the clause runs to the sentence end without another comma (not a
  // parenthetical such as "The theory, it is argued, was ...").
  const COMMA_SPLICE =
    /,\s*(it|he|she|they|we|I|this|that|these|those)\s+(is|was|were|are|has|have|had|took|takes|makes|made|began|begins|works|worked|seems|seemed|remains|remained|shows|showed|gives|gave|became|becomes|cannot|can|could|will|would|should|must|may|might|does|do|did)\b/g;
  const DISCOURSE_MARKERS = new Set([
    'first', 'second', 'third', 'finally', 'however', 'therefore', 'moreover',
    'meanwhile', 'next', 'then', 'also', 'thus', 'hence', 'instead',
  ]);
  const INVERTED_CONDITIONAL_OPENERS = new Set(['had', 'were', 'should']);
  const COMPLEMENTIZER_TAILS = new Set([
    'that', 'whether', 'if', 'because', 'although', 'though', 'while',
    'since', 'unless', 'when', 'whereas',
  ]);
  const SUBORDINATE_OPENERS = new Set([
    'when', 'whenever', 'after', 'before', 'while', 'if', 'unless', 'although',
    'though', 'because', 'since', 'as', 'until', 'once', 'whereas', 'whether',
    'that', 'who', 'whom', 'whose', 'which', 'where', 'wherever',
    'in', 'on', 'at', 'by', 'for', 'with', 'without', 'during', 'from', 'to',
    'into', 'onto', 'over', 'under', 'about', 'despite', 'through',
    'throughout', 'across', 'among', 'between', 'within', 'upon',
    'given', 'considering', 'regarding', 'concerning', 'according', 'based',
    'compared', 'due', 'owing', 'thanks',
    'provided', 'providing', 'supposing', 'assuming', 'even',
  ]);
  const COORDINATORS = new Set(['and', 'but', 'so', 'yet', 'or', 'nor', 'then', 'also']);
  // Multi-word subordinators whose first word alone is ambiguous ("as",
  // "so", "on", "even"). Match the full opener after stripping punctuation.
  const MULTIWORD_SUBORDINATOR =
    /^(?:(?:provided|providing|supposing|assuming)\s+that|as\s+long\s+as|so\s+long\s+as|on\s+condition\s+that|even\s+if|as\s+soon\s+as)\b/i;
  // A finite clause opened by a subordinator is dependent, so the comma
  // after it is not a splice. Recognize a conjunction in front too:
  // "... , and if he will come tomorrow, we will begin."
  const startsWithSubordinateClause = (words: string[]): boolean => {
    const first = words[0]?.toLowerCase() ?? '';
    if (SUBORDINATE_OPENERS.has(first)) return true;
    if (MULTIWORD_SUBORDINATOR.test(words.join(' '))) return true;
    if (COORDINATORS.has(first) && words.length > 1) {
      const second = words[1].toLowerCase();
      // "... , and were it not for the rain, we would have gone" is a
      // coordinated inverted conditional, not a comma splice.
      if (SUBORDINATE_OPENERS.has(second) || INVERTED_CONDITIONAL_OPENERS.has(second)) {
        return true;
      }
      return MULTIWORD_SUBORDINATOR.test(words.slice(1).join(' '));
    }
    return false;
  };
  while ((match = COMMA_SPLICE.exec(text)) !== null) {
    const commaOffset = match[0].indexOf(',');
    if (commaOffset < 0) continue;
    const prefix = text.slice(0, match.index);
    const segment = (prefix.split(/[,.;:!?]/).pop() ?? '').trim();
    // A leading quote or bracket is not part of the clause ("“Between you and
    // me, the revised schedule is worse ..."): strip it so opener detection
    // sees the real first word and a prepositional phrase is not a splice.
    const cleaned = segment.replace(/^[^A-Za-z0-9]+/, '');
    const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
    if (words.length < 3) continue;
    if (/ing$/i.test(words[0])) continue;
    // Inverted conditionals ("Had I known, I would have come") and a comma
    // after a complementizer ("He said that, he was tired") are not comma
    // splices; turning that comma into a semicolon would be worse.
    if (INVERTED_CONDITIONAL_OPENERS.has(words[0].toLowerCase())) continue;
    if (COMPLEMENTIZER_TAILS.has(words[words.length - 1].toLowerCase())) continue;
    if (DISCOURSE_MARKERS.has(words[words.length - 1].toLowerCase())) continue;
    if (startsWithSubordinateClause(words)) continue;
    const tail = text.slice(match.index + match[0].length).match(/^[^.;!?]*/)?.[0] ?? '';
    const nextComma = tail.indexOf(',');
    if (nextComma >= 0) {
      // A later comma is usually a parenthetical ("The theory, it is argued,
      // was ..."). It does not block the splice when it introduces a new
      // coordinated clause ("... instinct, and please ...").
      const afterComma = tail.slice(nextComma + 1).trimStart();
      const firstWord = afterComma.match(/^([A-Za-z]+)/)?.[1]?.toLowerCase();
      if (!['and', 'but', 'so', 'yet', 'or', 'nor'].includes(firstWord ?? '')) continue;
    }
    const start = match.index + commaOffset;
    candidates.push(
      makeTextCandidate(
        'SYN-COMMA-SPLICE-001',
        start,
        start + 1,
        ',',
        ';',
        0.98,
        'PUN',
        'Two independent clauses joined by a comma need a semicolon (or a conjunction).'
      )
    );
  }

  // The same splice with a full noun-phrase subject: "The experiment failed,
  // the team revised the protocol." Requires a determiner-led subject and a
  // finite verb, so appositives ("the theory, a model of cognition, was") and
  // lists do not qualify.
  const COMMA_SPLICE_NP =
    /,\s*((?:the|a|an|this|that|these|those|my|our|their|his|her|its)\s+[a-z][a-z-]*(?:\s+[a-z][a-z-]*)?)\s+(is|are|was|were|has|have|had|seems|seemed|remains|remained|shows|showed|became|becomes|works|worked|took|takes|makes|made|gives|gave|began|begins|does|do|did|[a-z]{3,}ed)\b/gi;
  while ((match = COMMA_SPLICE_NP.exec(text)) !== null) {
    const prefix = text.slice(0, match.index);
    const segment = (prefix.split(/[,.;:!?]/).pop() ?? '').trim();
    // A leading quote or bracket is not part of the clause ("“Between you and
    // me, the revised schedule is worse ..."): strip it so opener detection
    // sees the real first word and a prepositional phrase is not a splice.
    const cleaned = segment.replace(/^[^A-Za-z0-9]+/, '');
    const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
    if (words.length < 3) continue;
    if (/ing$/i.test(words[0])) continue;
    // Inverted conditionals ("Had I known, I would have come") and a comma
    // after a complementizer ("He said that, he was tired") are not comma
    // splices; turning that comma into a semicolon would be worse.
    if (INVERTED_CONDITIONAL_OPENERS.has(words[0].toLowerCase())) continue;
    if (COMPLEMENTIZER_TAILS.has(words[words.length - 1].toLowerCase())) continue;
    if (DISCOURSE_MARKERS.has(words[words.length - 1].toLowerCase())) continue;
    if (startsWithSubordinateClause(words)) continue;
    const tail = text.slice(match.index + match[0].length).match(/^[^.;!?]*/)?.[0] ?? '';
    const nextComma = tail.indexOf(',');
    if (nextComma >= 0) {
      const afterComma = tail.slice(nextComma + 1).trimStart();
      const firstWord = afterComma.match(/^([A-Za-z]+)/)?.[1]?.toLowerCase();
      if (!['and', 'but', 'so', 'yet', 'or', 'nor'].includes(firstWord ?? '')) continue;
      // "Mathematics is difficult, the news is bad, and ten dollars is too
      // much." is an asyndetic list of parallel clauses, not a splice.
      if (
        /\b(is|are|was|were|has|have|had)\b/i.test(segment) &&
        /^(?:[A-Z][a-z]+|[A-Za-z]+)\s+/.test(segment)
      ) {
        continue;
      }
    }
    candidates.push(
      makeTextCandidate(
        'SYN-COMMA-SPLICE-001',
        match.index,
        match.index + 1,
        ',',
        ';',
        0.98,
        'PUN',
        'Two independent clauses joined by a comma need a semicolon (or a conjunction).'
      )
    );
  }

  // Relative-pronoun fragment after a full stop: ". Which surprised everyone."
  // A non-restrictive "which" clause is safe to attach mechanically. Only a
  // full stop is attachable with a comma; "?" and "!" would need a rewrite.
  const RELATIVE_FRAGMENT = /\.\s+(Which|Whose)\b([^.!?]{2,60})\./g;
  while ((match = RELATIVE_FRAGMENT.exec(text)) !== null) {
    const word = match[1];
    const replacement = `, ${word.charAt(0).toLowerCase()}${word.slice(1)}${match[2]}.`;
    candidates.push(
      makeTextCandidate(
        'SYN-FRAGMENT-REL-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        'A relative clause cannot stand alone; attach it to the preceding sentence.'
      )
    );
  }

  // Adverbial fragments are attached only as suggestions: the correct
  // connective depends on the intended relation.
  const FRAGMENT =
    /([.!?])\s+(Who|Whom|That|Because|Although|While|When|If|Unless|Since|After|Before|Though)\b([^.!?]{2,60})\./g;
  while ((match = FRAGMENT.exec(text)) !== null) {
    const marker = match[1];
    const word = match[2];
    const replacement = `${
      marker === '.' ? ',' : marker
    } ${word.charAt(0).toLowerCase()}${word.slice(1)}${match[3]}.`;
    candidates.push(
      makeTextCandidate(
        'SYN-FRAGMENT-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.85,
        'SYN',
        'A subordinate clause cannot stand alone; attach it to the preceding sentence.'
      )
    );
  }

  // "He is not only a skilled linguist but also teaches" is ordinary,
  // grammatical English. Moving "is" after "not only" produced the unnatural
  // "He not only is ...", so the copula frame is deliberately left alone.
  // The genuinely non-parallel patterns are handled by BUT_ALSO_PRONOUN and
  // NOT_ONLY_FRONTED below.

  // "to read ..., to answer ..., and then they should write" -> "and then to write".
  const LIST_PARALLEL =
    /\band then\s+(they|we|he|she|I|you)\s+(?:should|will|would|can|could|must|may|might)\s+([a-z]+)\b/gi;
  while ((match = LIST_PARALLEL.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 240), match.index);
    if (!/,?\s*to\s+[a-z]+[^.]{0,100},\s*to\s+[a-z]+/i.test(before)) continue;
    candidates.push(
      makeTextCandidate(
        'SYN-PARALLEL-LIST-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `and then to ${match[2]}`,
        0.98,
        'SYN',
        'The coordinated list item should match the preceding "to + verb" form.'
      )
    );
  }

  // Dangling gerund opener + inanimate matrix subject + first-person cue.
  const DANGLE =
    /(^|[.!?]\s+)([A-Z][a-z]+ing)\b([^,]{0,60}),\s*((?:the|a|an|this|that|these|those)\s+[a-z]+[^.;!?]{0,60})\./g;
  while ((match = DANGLE.exec(text)) !== null) {
    // The agent cue must be an agent phrase ("without me", "by me"), not any
    // first-person word. "the paintings caught my attention" does not name an
    // agent, so the rewrite stays a suggestion (or is not offered at all).
    if (!/\b(?:by|without|for|to|with|around|near|behind|beside)\s+me\b/i.test(match[4])) continue;
    const base = baseFromGerund(match[2]);
    if (!base) continue;
    const replacement = `${match[1]}When I ${simplePast(base)}${match[3]}, ${match[4]}.`;
    candidates.push(
      makeTextCandidate(
        'SYN-DANG-GERUND-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `The introductory gerund "${match[2]}" needs the agent as the matrix subject; rewrite with an explicit agent.`
      )
    );
  }

  // "Not only did he refuse ..., but also she presented ..." -> "but she
  // also presented ...". With a subject pronoun the focus particle belongs
  // after the subject, not before it.
  const BUT_ALSO_PRONOUN = /\bbut also\s+(he|she|they|we|I|you)\s+([a-z]+)\b/gi;
  while ((match = BUT_ALSO_PRONOUN.exec(text)) !== null) {
    // "Not only he but also she are here": the two noun phrases share the
    // predicate, so "but also she" is the correlative subject, not a clause
    // whose adverb should move. Only move "also" after the pronoun when the
    // first "not only" clause has its own finite verb (clausal coordination).
    const notOnlyIndex = text.toLowerCase().lastIndexOf('not only', match.index);
    if (notOnlyIndex >= 0) {
      const between = text.slice(notOnlyIndex + 'not only'.length, match.index);
      if (
        between.length < 100 &&
        !/\b(?:did|does|do|is|are|was|were|has|have|had|can|could|will|would|should|must|[a-z]+ed)\b/i.test(
          between
        )
      ) {
        continue;
      }
    }
    candidates.push(
      makeTextCandidate(
        'SYN-PARALLEL-NOT-ONLY-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `but ${match[1]} also ${match[2]}`,
        0.98,
        'SYN',
        'With a subject pronoun, "also" follows the subject: "but she also ...".'
      )
    );
  }

  // "The team analyzed the data, and publishing the results." -> "The team
  // analyzed the data and published the results." A coordinated second verb
  // must match the finite past form of the first and needs no comma.
  const PAST_AND_GERUND =
    /\b([a-z]{2,}ed)\b([^,.;!?]{0,45}),\s+and\s+([a-z]{2,}ing)(?=\s+(?:the|a|an|this|that|these|those|his|her|their|our|its|them|it|us)\b)/gi;
  while ((match = PAST_AND_GERUND.exec(text)) !== null) {
    const base = baseFromGerund(match[3]);
    if (!base) continue;
    const pastVerb = simplePast(base);
    const replacement = `${match[1]}${match[2]} and ${matchCase(match[3], pastVerb)}`;
    candidates.push(
      makeTextCandidate(
        'SYN-PARALLEL-LIST-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `The coordinated verb must match the finite past form: "${match[1]} ... and ${pastVerb}".`
      )
    );
  }

  // "needs to quickly review the figures, focus on the core deliverables,
  // and submitting a clean copy" -> "and submit a clean copy". A gerund in the
  // last conjunct of a to-infinitive list breaks parallelism.
  const INFINITIVE_LIST_GERUND =
    /\bto\s+(?:(?:quickly|carefully|thoroughly|promptly|regularly|properly|fully)\s+)?([a-z]{3,})\s+([^,.;!?]{1,50}),\s+([a-z]{3,})\s+([^,.;!?]{1,50}),\s+and\s+([a-z]{4,}ing)\b/gi;
  while ((match = INFINITIVE_LIST_GERUND.exec(text)) !== null) {
    const base = baseFromGerund(match[5]);
    if (!base) continue;
    if (/\band\b/i.test(`${match[2]} ${match[4]}`)) continue;
    if (/(?:ed|ing)$/i.test(match[1]) || /(?:ed|ing)$/i.test(match[3])) continue;
    const after = text.slice(match.index + match[0].length);
    // "and submitting forms is forbidden" is a gerund subject, not a conjunct.
    if (/^\s+(?:is|are|was|were|will|would|can|could|should|must|has|have|had)\b/i.test(after)) continue;
    const andOffset = match[0].length - match[5].length - 4;
    const start = match.index + andOffset;
    const end = start + 4 + match[5].length;
    candidates.push(
      makeTextCandidate(
        'SYN-PARALLEL-LIST-001',
        start,
        end,
        text.slice(start, end),
        `and ${matchCase(match[5], base)}`,
        0.98,
        'SYN',
        `The final conjunct of the to-infinitive list takes the base verb "${base}", not the gerund "${match[5]}".`
      )
    );
  }

  // "Although the sample was small, The findings ..." -> lowercase. A
  // capitalized function word cannot start a new sentence after a comma.
  const MID_SENTENCE_CASE =
    /,\s+(The|This|That|These|Those|It|He|She|We|They|There)\s+([a-z][a-z-]*)/g;
  while ((match = MID_SENTENCE_CASE.exec(text)) !== null) {
    const before = text.slice(0, match.index);
    const previousWord = before.match(/([A-Za-z]+)\s*$/)?.[1]?.toLowerCase();
    if (previousWord && REPORTING_FORMS.has(previousWord)) continue;
    const lowered = `${match[1].charAt(0).toLowerCase()}${match[1].slice(1)}`;
    candidates.push(
      makeTextCandidate(
        'PUN-MID-SENTENCE-CASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `, ${lowered} ${match[2]}`,
        0.98,
        'PUN',
        `"${match[1]}" begins a new sentence only after terminal punctuation; after a comma it stays lowercase.`      )
    );
  }

  // "Not only he is ..." -> "Not only is he ...": fronting "not only"
  // triggers subject-auxiliary inversion.
  const NOT_ONLY_FRONTED =
    /\b(Not only|not only)\s+(he|she|it|they|we|I|you)\s+(is|are|was|were|has|have|had|can|could|will|would|should|must|does|do|did)\b/g;
  while ((match = NOT_ONLY_FRONTED.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'SYN-PARALLEL-NOT-ONLY-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]} ${match[3]} ${match[2]}`,
        0.98,
        'SYN',
        `Fronted "${match[1]}" requires subject-auxiliary inversion: "${match[1]} ${match[3]} ${match[2]}".`
      )
    );
  }

  // "to read ..., answer ..., and then writing" -> "... and then write":
  // the coordinated list item must match the preceding bare infinitive.
  const LIST_THEN_GERUND = /\band then\s+([a-z]+ing)\b/gi;
  while ((match = LIST_THEN_GERUND.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 220), match.index);
    if (!/\bto\s+[a-z]+\b/i.test(before)) continue;
    if (!/,/.test(before)) continue;
    const base = baseFromGerund(match[1]);
    if (!base) continue;
    candidates.push(
      makeTextCandidate(
        'SYN-PARALLEL-LIST-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `and then ${matchCase(match[1], base)}`,
        0.98,
        'SYN',
        `The coordinated list item must match the preceding bare infinitive: "and then ${base}".`
      )
    );
  }

  return candidates;
}

/**
 * Relative-clause agreement with a quantified "kind of" head:
 * "several kinds of error that appears" -> "that appear". The relative pronoun
 * modifies the plural head ("kinds"), not the singular noun inside the "of"
 * phrase. Singular heads are handled symmetrically.
 */
function addKindRelativeAgreementCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const PLURAL_KINDS =
    /\b(kinds|types|forms|sorts|categories|classes|varieties)\s+of\s+[a-z][a-z-]*\s+(that|which)\s+([a-z]+)\b/gi;
  const SINGULAR_KINDS =
    /\b(kind|type|form|sort|category|class|variety)\s+of\s+[a-z][a-z-]*\s+(that|which)\s+([a-z]+)\b/gi;
  let match: RegExpExecArray | null;

  while ((match = PLURAL_KINDS.exec(text)) !== null) {
    const surface = match[3].toLowerCase();
    const info = presentVerbInfo(surface);
    if (!info || info.agreement !== 'third-singular') continue;
    // Preserve the tense of the copula and use a real plural form, not "be".
    const target = surface === 'was' ? 'were' : surface === 'is' ? 'are' : info.base;
    const replacement = `${match[0].slice(0, -match[3].length)}${target}`;
    candidates.push(
      makeTextCandidate(
        'AGR-REL-KIND-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `The relative pronoun modifies the plural head "${match[1]}", so the verb should be "${target}".`
      )
    );
  }

  while ((match = SINGULAR_KINDS.exec(text)) !== null) {
    const surface = match[3].toLowerCase();
    const info = presentVerbInfo(surface);
    if (!info || info.agreement === 'third-singular') continue;
    const target =
      surface === 'were' ? 'was' : surface === 'are' ? 'is' : agreeVerb(info.base, 'third-singular');
    if (!target) continue;
    const replacement = `${match[0].slice(0, -match[3].length)}${target}`;
    candidates.push(
      makeTextCandidate(
        'AGR-REL-KIND-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `The relative pronoun modifies the singular head "${match[1]}", so the verb should be "${target}".`
      )
    );
  }

  return candidates;
}

/**
 * A capitalized common word after a comma + coordinator inside a sentence is a
 * capitalization slip: "..., but The number ..." -> "..., but the number ...".
 * Proper nouns are skipped by requiring a lowercase word after the determiner.
 */
function addMidSentenceCapitalizationCandidates(text: string): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  const MID_CAP =
    /,\s+(and|but|or|so|yet)\s+(The|A|An|This|That|These|Those|It|They|We|He|She|There)\b(?=\s+[a-z])/g;
  let match: RegExpExecArray | null;
  while ((match = MID_CAP.exec(text)) !== null) {
    const word = match[2];
    const offset = match[0].lastIndexOf(word);
    if (offset < 0) continue;
    const start = match.index + offset;
    const replacement = `${word.charAt(0).toLowerCase()}${word.slice(1)}`;
    candidates.push(
      makeTextCandidate(
        'PUN-CAP-MID-001',
        start,
        start + word.length,
        word,
        replacement,
        0.99,
        'PUN',
        `"${word}" begins a new clause inside the sentence, so it should not be capitalized.`
      )
    );
  }
  return candidates;
}

/**
 * Inflected past forms that unambiguously point back to a base verb. Ambiguous
 * forms that are also base forms ("read", "cut", "put") are excluded so that
 * "to read" is never rewritten.
 */
const PAST_FORM_TO_BASE: Readonly<Record<string, string>> = (() => {
  const ambiguous = new Set([
    'read', 'cut', 'put', 'set', 'let', 'hit', 'shut', 'cost', 'hurt',
    'spread', 'bet', 'burst', 'cast', 'thrust', 'wed', 'rid', 'shed', 'split',
  ]);
  const map: Record<string, string> = {};
  for (const [base, forms] of Object.entries(IRREGULAR_VERBS)) {
    if (forms.past === base || ambiguous.has(forms.past)) continue;
    map[forms.past] = base;
  }
  return map;
})();

const CAPABLE_OF_VERBS = new Set([
  'handle', 'manage', 'lead', 'provide', 'process', 'achieve', 'perform',
  'deliver', 'maintain', 'produce', 'operate', 'adapt', 'resist', 'explain',
  'describe', 'solve', 'detect', 'measure', 'predict', 'identify', 'control',
  'understand', 'recognize', 'recognise', 'implement', 'design', 'build',
  'create', 'generate', 'sustain', 'support', 'defend', 'justify', 'assess',
  'evaluate', 'interpret', 'translate', 'communicate', 'reproduce',
  'replicate', 'repeating', 'repeat', 'analyze', 'analyse', 'verify', 'test',
  'validate', 'monitor', 'model', 'compute', 'calculate', 'simulate',
  'diagnose', 'treat', 'prevent', 'reduce', 'increase', 'improve', 'optimize',
  'optimise', 'automate', 'integrate', 'scale', 'learn', 'reason', 'plan',
  'organize', 'organise', 'coordinate', 'supervise', 'negotiate', 'persuade',
  'do', 'use', 'make', 'get', 'see', 'read', 'write', 'speak', 'play', 'run',
  'work', 'teach', 'study', 'carry', 'hold', 'keep', 'find', 'give', 'take',
  'change', 'help', 'show', 'tell', 'ask', 'try', 'live', 'move', 'think',
  'know', 'choose', 'draw', 'fix', 'repair', 'cook', 'drive', 'swim', 'sing',
  'dance',
]);

const REPORTING_FORMS = new Set([
  'said', 'say', 'says', 'reported', 'report', 'reports', 'stated', 'state',
  'states', 'claimed', 'claim', 'claims', 'believed', 'believe', 'believes',
  'thought', 'think', 'thinks', 'suggested', 'suggest', 'suggests', 'noted',
  'note', 'notes', 'mentioned', 'mention', 'mentions', 'explained', 'explain',
  'explains', 'admitted', 'admit', 'admits', 'argued', 'argue', 'argues',
  'showed', 'show', 'shows', 'indicated', 'indicate', 'indicates', 'observed',
  'observe', 'observes', 'found', 'find', 'finds', 'knew', 'know', 'knows',
  'heard', 'hear', 'hears', 'felt', 'feel', 'feels',
]);

/**
 * Verb-form and usage families that the tagger-backed analyser does not cover:
 * infinitives after "to", "capable of" + gerund, modal + "able to", distributive
 * "each of them", nonrestrictive "that", object-pronoun coordination, and a few
 * high-frequency confusables.
 */
function addUsageAndFormCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  // "asked to wrote" -> "asked to write". Only unambiguous past forms are
  // touched, so "to read"/"to cut" stay intact.
  const TO_PAST = /\b(to)\s+([a-z]+)\b/gi;
  while ((match = TO_PAST.exec(text)) !== null) {
    const base = PAST_FORM_TO_BASE[match[2].toLowerCase()];
    if (!base) continue;
    const replacement = `${match[1]} ${matchCase(match[2], base)}`;
    candidates.push(
      makeTextCandidate(
        'VAL-INFINITIVE-PAST-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `The infinitive marker "to" takes the base form "${base}", not the past "${match[2]}".`
      )
    );
  }

  // "capable of handle" -> "capable of handling".
  const CAPABLE_OF = /\b((?:in)?capable)\s+of\s+([a-z]+)\b/gi;
  while ((match = CAPABLE_OF.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    if (!CAPABLE_OF_VERBS.has(verb) || verb.endsWith('ing')) continue;
    const gerundForm = toGerund(match[2]);
    const replacement = `${match[1]} of ${matchCase(match[2], gerundForm)}`;
    candidates.push(
      makeTextCandidate(
        'BC-PREP-CAPABLE-GERUND-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'PREP',
        `"Capable of" selects a gerund: "capable of ${gerundForm}".`
      )
    );
  }

  // "can able to solve" -> "can solve"; "could able to" -> "could".
  const MODAL_ABLE =
    /\b(can|could|will|would|should|must|may|might)\s+(able|unable)\s+to\s+([a-z]+)\b/gi;
  while ((match = MODAL_ABLE.exec(text)) !== null) {
    const replacement = `${match[1]} ${match[3]}`;
    candidates.push(
      makeTextCandidate(
        'BC-MODAL-ABLE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        `A modal and "able to" cannot stack; use "${match[1]} ${match[3]}".`
      )
    );
  }

  // "each of them have" -> "each of them has".
  const EACH_OF =
    /\b(each)\s+of\s+(them|us|you)\s+(have|are|were|do)\b/gi;
  const EACH_VERB: Record<string, string> = {
    have: 'has',
    are: 'is',
    were: 'was',
    do: 'does',
  };
  while ((match = EACH_OF.exec(text)) !== null) {
    const target = EACH_VERB[match[3].toLowerCase()];
    if (!target) continue;
    const replacement = `${match[1]} of ${match[2]} ${matchCase(match[3], target)}`;
    candidates.push(
      makeTextCandidate(
        'AGR-EACH-OF-PRON-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `"Each of ${match[2]}" is singular and takes "${target}".`
      )
    );
  }

  // "each of them ... their own" -> "... its own".
  const EACH_POSSESSIVE =
    /\b(each)\s+of\s+(them|us|you)\b([^,.;!?]{0,40}?)\b(their)\b/gi;
  while ((match = EACH_POSSESSIVE.exec(text)) !== null) {
    const pronounOffset = match[0].lastIndexOf(match[4]);
    if (pronounOffset < 0) continue;
    const start = match.index + pronounOffset;
    candidates.push(
      makeTextCandidate(
        'AGR-EACH-OF-PRON-002',
        start,
        start + match[4].length,
        match[4],
        'its',
        0.98,
        'AGR',
        `"Each of ${match[2]}" is singular, so the possessive is "its".`
      )
    );
  }

  // "in a haste" -> "in haste".
  const IN_A_HASTE = /\bin\s+a\s+haste\b/gi;
  while ((match = IN_A_HASTE.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'BC-COLLOC-IN-HASTE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        'in haste',
        0.98,
        'ART',
        'The fixed phrase is "in haste", without an article.'
      )
    );
  }

  // Nonrestrictive ", that was ..." / ", that annoyed ..." -> ", which ...".
  // Guarded against a reporting verb before the comma ("He said, that was ...")
  // and pronouns. Lexical past verbs extend the original auxiliary-only frame.
  const NONRESTRICTIVE_THAT =
    /,\s*(that)\s+([a-z]+)\b/gi;
  const THAT_FINITE_LEXICAL = (word: string): boolean => {
    const lower = word.toLowerCase();
    if (
      [
        'was', 'were', 'is', 'are', 'has', 'have', 'had', 'does', 'do', 'did',
        'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
      ].includes(lower)
    ) {
      return true;
    }
    if (PAST_FORM_TO_BASE[lower] !== undefined) return true;
    return /^[a-z]{3,}ed$/.test(lower);
  };
  while ((match = NONRESTRICTIVE_THAT.exec(text)) !== null) {
    const verbWord = match[2].toLowerCase();
    if (!THAT_FINITE_LEXICAL(verbWord)) continue;
    const before = text.slice(0, match.index).match(/([A-Za-z]+)\s*$/)?.[1];
    if (!before) continue;
    const lower = before.toLowerCase();
    if (REPORTING_FORMS.has(lower)) continue;
    if (['i', 'he', 'she', 'we', 'they', 'you', 'it'].includes(lower)) continue;
    if (['so', 'such', 'now', 'given', 'provided', 'except', 'but', 'and'].includes(lower)) continue;
    const replacement = `, which ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'REL-THAT-NONRESTRICTIVE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        'A nonrestrictive relative clause after a comma takes "which", not "that".'
      )
    );
  }

  // "He failed the test, what surprised everyone" -> ", which surprised".
  const NONRESTRICTIVE_WHAT = /,\s*(what)\s+([a-z]+)\b/gi;
  while ((match = NONRESTRICTIVE_WHAT.exec(text)) !== null) {
    const verbWord = match[2].toLowerCase();
    const finitePast =
      PAST_FORM_TO_BASE[verbWord] !== undefined || /^[a-z]{3,}ed$/.test(verbWord);
    if (!finitePast) continue;
    const before = text.slice(0, match.index).match(/([A-Za-z]+)\s*$/)?.[1]?.toLowerCase();
    if (before && (REPORTING_FORMS.has(before) || ['i', 'he', 'she', 'we', 'they', 'you', 'it'].includes(before))) {
      continue;
    }
    const replacement = `, which ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'REL-THAT-NONRESTRICTIVE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SYN',
        'A nonrestrictive relative clause after a comma takes "which", not "what".'
      )
    );
  }

  // "Me and my colleague" -> "My colleague and I"; "Him and his friend" ->
  // "His friend and he". Object pronouns in subject coordination.
  const OBJECT_SUBJECT: Record<string, string> = {
    me: 'I',
    myself: 'I',
    him: 'he',
    her: 'she',
    us: 'we',
    them: 'they',
  };
  // Forms that are verbs rather than nouns. "Me and her left" must not be
  // parsed as the noun phrase "her left" followed by a stray "and I".
  const IRREGULAR_VERB_FORMS = new Set<string>();
  for (const forms of Object.values(IRREGULAR_VERBS)) {
    IRREGULAR_VERB_FORMS.add(forms.past);
    IRREGULAR_VERB_FORMS.add(forms.participle);
  }
  const looksLikeVerbForm = (word: string): boolean => {
    const lower = word.toLowerCase();
    return /(?:ed|ing)$/.test(lower) || IRREGULAR_VERB_FORMS.has(lower);
  };
  const OBJECT_AND_POSSESSIVE =
    /\b(Me|Him|Her|Us|Them|Myself)\s+and\s+(my|his|her|our|their)\s+([a-z]+)\b/gi;
  while ((match = OBJECT_AND_POSSESSIVE.exec(text)) !== null) {
    const subject = OBJECT_SUBJECT[match[1].toLowerCase()];
    if (!subject) continue;
    if (looksLikeVerbForm(match[3])) continue;
    // Only rewrite a subject-position coordination ("Me and my friend went"),
    // never a postverbal object ("thanked her and her assistant").
    const beforeCoord = text.slice(Math.max(0, match.index - 24), match.index);
    if (
      match.index > 0 &&
      !/(?:^|[.!?;]\s+|,\s+|\band\s+|\bbut\s+|\bthat\s+)$/i.test(beforeCoord)
    ) {
      continue;
    }
    const possessive = matchCase(match[1], match[2]);
    const noun = matchCase(match[3], match[3]);
    const replacement = `${possessive.charAt(0).toUpperCase()}${possessive.slice(1)} ${noun} and ${subject}`;
    candidates.push(
      makeTextCandidate(
        'AGR-PRON-SUBJECT-COORD-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `Subject coordination takes the subject pronoun "${subject}" and puts the other person first.`
      )
    );
  }
  const OBJECT_AND_NAME = /\b(Me|Him|Her|Us|Them|Myself)\s+and\s+([A-Z][a-z]+)\b/g;
  while ((match = OBJECT_AND_NAME.exec(text)) !== null) {
    const subject = OBJECT_SUBJECT[match[1].toLowerCase()];
    if (!subject) continue;
    // Only subject-position coordination. After a preposition, verb, or
    // conjunction inside an object phrase ("I invited her and David"), the
    // object-case pronoun is already correct.
    const before = text.slice(0, match.index).trimEnd();
    const prevToken = before.match(/([A-Za-z]+|[",;:.!?(\[]+)\s*$/)?.[1] ?? '';
    const isSubjectPosition =
      !prevToken ||
      /^[",;:.!?(\[]+$/.test(prevToken) ||
      /^(?:and|but|or|nor|yet|so|although|though|because|when|while|if|unless|since|after|before|that)$/i.test(
        prevToken
      );
    if (!isSubjectPosition) continue;
    // Traditional courtesy order keeps "Me and Sarah" -> "Sarah and I";
    // other object pronouns in subject coordination take natural order.
    const isMe = match[1].toLowerCase() === 'me' || match[1].toLowerCase() === 'myself';
    const subjectName = `${subject.charAt(0).toUpperCase()}${subject.slice(1)}`;
    const replacement = isMe
      ? `${match[2]} and ${subject}`
      : `${subjectName} and ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'AGR-PRON-SUBJECT-COORD-002',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `Subject coordination takes the subject-case pronoun "${subjectName}".`
      )
    );
  }

  // "principal of least effort" -> "principle of least effort". The word
  // "principal" is legitimate for a school head or a sum of money, so only
  // fixed abstract phrases are rewritten.
  const PRINCIPLE_PHRASES =
    /\b(the|a|an)\s+principal\s+of\s+(least|relativity|superposition|conservation|correspondence|equivalence|parsimony|nonviolence|justice)\b/gi;
  while ((match = PRINCIPLE_PHRASES.exec(text)) !== null) {
    const replacement = `${match[1]} principle of ${match[2]}`;
    candidates.push(
      makeTextCandidate(
        'SPELL-PRINCIPLE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SPELL',
        'The abstract rule is a "principle"; "principal" means chief or a school head.'
      )
    );
  }

  // "they're equipment" / "there writing skills" / "there own laptops" ->
  // "their". The mass-noun frame covers "they're equipment" and "there
  // equipment"; "there" before a noun phrase (or "own" + noun) is the
  // possessive determiner, not the locative/existential "there".
  const THEYRE_MASS = /\b(they're|there)\s+([a-z]+)\b/gi;
  while ((match = THEYRE_MASS.exec(text)) !== null) {
    const word = match[2].toLowerCase();
    const pronoun = match[1].toLowerCase();
    let applies = isMassNoun(word);
    const first = nextTermAfter(sentences, match.index + match[1].length);
    const following = first ? nextTermAfter(sentences, first.end) : null;
    const isPlainNoun = (term: Term | null) =>
      !!term &&
      hasTag(term, 'Noun') &&
      !hasTag(term, 'Verb') &&
      !hasTag(term, 'Adverb') &&
      !hasTag(term, 'Determiner') &&
      !hasTag(term, 'Pronoun') &&
      !hasTag(term, 'ProperNoun');
    if (!applies && pronoun === "they're") {
      if (word === 'own') applies = isPlainNoun(following);
      else applies = isPlainNoun(first) && !isMassNoun(word);
    }
    if (!applies && pronoun === 'there') {
      if (word === 'own') {
        applies = isPlainNoun(following);
      } else if (
        first &&
        first.normal === word &&
        isPlainNoun(first)
      ) {
        applies = true;
      } else if (
        first &&
        hasTag(first, 'Adjective') &&
        isPlainNoun(following)
      ) {
        // "there diagnostic report" -> "their diagnostic report":
        // a locative/existential "there" cannot take an attributive adjective.
        applies = true;
      }
    }
    if (!applies) continue;
    const replacement = `${matchCase(match[1], 'their')} ${match[2]}`;
    if (replacement === match[0]) continue;
    candidates.push(
      makeTextCandidate(
        'SPELL-THEIR-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SPELL',
        `Before the noun "${match[2]}", the possessive "their" is required.`
      )
    );
  }

  // "was lose" -> "was loose". "Lose" is a verb; the adjective is "loose".
  const COPULA_LOSE =
    /\b(was|were|is|are|be|been|being|felt|feels|feel|seems|seemed)\s+lose\b/gi;
  while ((match = COPULA_LOSE.exec(text)) !== null) {
    const replacement = `${match[1]} loose`;
    candidates.push(
      makeTextCandidate(
        'SPELL-LOOSE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'SPELL',
        'The adjective is "loose"; "lose" is the verb.'
      )
    );
  }

  // "revise more careful" -> "revise more carefully". Only manner verbs that
  // clearly take an adverbial, so "a more careful review" is untouched.
  const MANNER_VERB_MORE_ADJ =
    /\b(revise[sd]?|writes?|wrote|written|speak(?:s|ing)?|spoke|works?|worked|drives?|drove|walks?|walked|runs?|ran|stud(?:y|ies|ied)|reads?|handles?|handled|treat(?:s|ed)?|behave[sd]?|perform(?:s|ed)?|explain(?:s|ed)?|describe[sd]?|analy[sz]e[sd]?|check(?:s|ed)?|plans?|planned|thinks?|thought|acts?|acted|moves?|moved|talks?|talked|listens?|listened|respond(?:s|ed)?|answers?|answered)\s+(more|less)\s+(careful|quick|slow|serious|clear|quiet|loud|frequent|recent|confident|accurate|precise|efficient|effective|thorough|direct|honest)\b/gi;
  while ((match = MANNER_VERB_MORE_ADJ.exec(text)) !== null) {
    const adverb = adverbForm(match[3]);
    if (!adverb) continue;
    const replacement = `${match[1]} ${match[2]} ${matchCase(match[3], adverb)}`;
    candidates.push(
      makeTextCandidate(
        'BC-ADV-MANNER-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'ADV',
        `"${match[1]}" is modified by an adverb: "${match[2]} ${adverb}".`
      )
    );
  }

  // "read the text careful" -> "read the text carefully": an adjective after
  // a verb's object modifies the verb and takes the adverb form.
  const MANNER_OBJ_ADJ =
    /\b(read|reads|reading|write|writes|writing|wrote|speak|speaks|speaking|spoke|work|works|working|drive|drives|driving|walk|walks|walking|run|runs|running|study|studies|studying|handle|handles|handling|treat|treats|treating|behave|behaves|behaving|perform|performs|performing|explain|explains|explaining|describe|describes|describing|analy[sz]e[sd]?|analy[sz]ing|check|checks|checking|plan|plans|planning|think|thinks|thinking|act|acts|acting|move|moves|moving|talk|talks|talking|listen|listens|listening|respond|responds|responding|answer|answers|answering|revise|revises|revising|review|reviews|reviewing|complete|completes|completing|finish|finishes|finishing|present|presents|presenting|discuss|discusses|discussing)\s+((?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+[a-z][a-z-]*)\s+(careful|quick|slow|serious|clear|quiet|loud|frequent|recent|confident|accurate|precise|efficient|effective|thorough|direct|honest)\b/gi;
  while ((match = MANNER_OBJ_ADJ.exec(text)) !== null) {
    const adverb = adverbForm(match[3]);
    if (!adverb) continue;
    candidates.push(
      makeTextCandidate(
        'BC-ADV-MANNER-OBJ-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]} ${match[2]} ${matchCase(match[3], adverb)}`,
        0.98,
        'ADV',
        `"${match[1]} ${match[2]}" is modified by the adverb "${adverb}", not the adjective "${match[3]}".`
      )
    );
  }

  // "she spoke clear and calm" -> "she spoke clearly and calmly". A
  // coordinated predicative complement of a manner verb takes adverb forms;
  // copular verbs ("looked tired and calm") are excluded.
  const MANNER_VERB_COORD_ADJ =
    /\b(spoke|talked|walked|worked|wrote|wrote|read|acted|performed|responded|replied|explained|described|listened|moved|sang|ran|drove|answered|studied|checked|analys[sz]ed|reviewed|presented)\s+(clear|quick|slow|serious|quiet|loud|careful|calm|polite|honest|confident|thorough|accurate|precise|efficient|effective|direct|frequent|recent|soft|gentle)\s+and\s+(clear|quick|slow|serious|quiet|loud|careful|calm|polite|honest|confident|thorough|accurate|precise|efficient|effective|direct|frequent|recent|soft|gentle)\b/gi;
  while ((match = MANNER_VERB_COORD_ADJ.exec(text)) !== null) {
    const first = adverbForm(match[2]);
    const second = adverbForm(match[3]);
    if (!first || !second) continue;
    candidates.push(
      makeTextCandidate(
        'BC-ADV-MANNER-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]} ${matchCase(match[2], first)} and ${matchCase(match[3], second)}`,
        0.98,
        'ADV',
        `"${match[1]}" is modified by the coordinated adverbs "${first} and ${second}".`
      )
    );
  }

  // "neither X nor the supervisor were" -> "was" (formal proximity agreement).
  const NEITHER_NOR =
    /\bneither\s+[^.;,]{1,50}?\bnor\s+(?:the\s+|a\s+|an\s+)?([a-z]+)\s+(were|are|have|do)\b/gi;
  while ((match = NEITHER_NOR.exec(text)) !== null) {
    const nearer = match[1].toLowerCase();
    if (nearer.endsWith('s')) continue;
    if (['people', 'children', 'men', 'women', 'feet', 'teeth', 'mice', 'data', 'criteria', 'phenomena'].includes(nearer)) continue;
    const target =
      match[2].toLowerCase() === 'were'
        ? 'was'
        : match[2].toLowerCase() === 'are'
          ? 'is'
          : match[2].toLowerCase() === 'have'
            ? 'has'
            : 'does';
    const replacement = `${match[0].slice(0, match[0].length - match[2].length)}${matchCase(match[2], target)}`;
    candidates.push(
      makeTextCandidate(
        'AGR-NEITHER-NOR-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `With "neither ... nor", the verb agrees with the nearer subject "${match[1]}".`
      )
    );
  }

  // "The committee have" -> "The committee has". Institutional collectives are
  // singular under the engine's neutral/US default, matching the "its" pronoun
  // rule. Human collectives (team, staff, family) are deliberately untouched.
  const collectives = [...INSTITUTIONAL_COLLECTIVES].join('|');
  const INSTITUTIONAL_VERB = new RegExp(
    `\\b(the|this|that|our)\\s+(${collectives})\\s+(have|are|were|do)\\b`,
    'gi'
  );
  const COLLECTIVE_VERB: Record<string, string> = {
    have: 'has',
    are: 'is',
    were: 'was',
    do: 'does',
  };
  while ((match = INSTITUTIONAL_VERB.exec(text)) !== null) {
    const target = COLLECTIVE_VERB[match[3].toLowerCase()];
    if (!target) continue;
    const replacement = `${match[1]} ${match[2]} ${matchCase(match[3], target)}`;
    candidates.push(
      makeTextCandidate(
        'AGR-COLLECTIVE-VERB-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'AGR',
        `The institutional collective "${match[2]}" is singular and takes "${target}".`
      )
    );
  }

  // "the amount of mistakes" -> "the number of mistakes": "amount" is for
  // uncountable mass, "number" for countable plurals.
  const AMOUNT_OF_PLURAL = /\bamount\s+of\s+([a-z]+)\b/gi;
  while ((match = AMOUNT_OF_PLURAL.exec(text)) !== null) {
    if (!isCountPlural(match[1])) continue;
    candidates.push(
      makeTextCandidate(
        'DET-AMOUNT-NUMBER-001',
        match.index,
        match.index + 'amount'.length,
        'amount',
        matchCase('amount', 'number'),
        0.98,
        'AGR',
        `"${match[1]}" is countable, so use "number of" rather than "amount of".`
      )
    );
  }

  // "clear weather the meeting ..." -> "clear whether the meeting ...".
  // Only an uncertainty frame followed by a clause qualifies; genuine weather
  // ("clear weather today") is untouched.
  const WEATHER_WHETHER =
    /\b(clear|unclear|uncertain|doubtful|unknown|questionable|asked|ask|asks|wonder|wonders|wondered|know|knows|knew|determine|determines|determined|decide|decides|decided|check|checks|checked)\s+weather\b/gi;
  while ((match = WEATHER_WHETHER.exec(text)) !== null) {
    const after = text.slice(match.index + match[0].length);
    const nextWord = after.match(/^\s+([A-Za-z]+)/)?.[1]?.toLowerCase();
    if (
      !nextWord ||
      ![
        'the', 'a', 'an', 'this', 'that', 'these', 'those', 'it', 'they',
        'we', 'he', 'she', 'i', 'you', 'there', 'to', 'if',
      ].includes(nextWord)
    ) {
      continue;
    }
    candidates.push(
      makeTextCandidate(
        'WORD-WEATHER-WHETHER-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]} whether`,
        0.98,
        'WORD',
        `The clause connector is "whether", not the noun "weather": "${match[1]} whether ...".`
      )
    );
  }

  // "The new policy effects every employee" -> "affects". The tagger reads
  // "effects" as a verb; only a singular noun subject followed by an object
  // qualifies, so the noun "effects" stays intact.
  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 1; i < terms.length - 1; i++) {
      const term = terms[i];
      if (term.normal !== 'effects' || !hasTag(term, 'Verb')) continue;
      const subject = terms[i - 1];
      if (!hasTag(subject, 'Noun') || hasTag(subject, 'Plural')) continue;
      if (hasTag(subject, 'Pronoun') || hasTag(subject, 'Verb')) continue;
      const object = terms[i + 1];
      if (!object) continue;
      if (
        !hasTag(object, 'Determiner') &&
        !hasTag(object, 'Pronoun') &&
        !hasTag(object, 'Noun') &&
        !hasTag(object, 'ProperNoun')
      ) {
        continue;
      }
      candidates.push(
        makeCandidate(
          'WORD-AFFECT-EFFECT-001',
          term,
          matchCase(term.text, 'affects'),
          0.98,
          'WORD',
          `The verb is "affects" (to influence); "effects" is the noun. The singular subject "${subject.text}" takes "affects".`
        )
      );
    }
  }

  // "did not had" -> "did not have": do-support takes the base verb.
  const DO_SUPPORT = /\b(do|does|did|don't|doesn't|didn't)\s+(not\s+)?([a-z]+)\b/gi;
  while ((match = DO_SUPPORT.exec(text)) !== null) {
    const pastForm = match[3].toLowerCase();
    // Irregular pasts come from the curated map; regular -ed pasts
    // ("did not examined") recover their base when the result is a known verb.
    const base = PAST_FORM_TO_BASE[pastForm] ?? baseFromPast(pastForm);
    if (!base || base === pastForm) continue;
    const replacement = `${match[1]} ${match[2] ?? ''}${matchCase(match[3], base)}`;
    candidates.push(
      makeTextCandidate(
        'TNS-DO-SUPPORT-BASE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `The auxiliary "${match[1]}" takes the base verb "${base}", not the past form "${match[3]}".`
      )
    );
  }

  // "made everyone frustrating" -> "frustrated": the object complement is the
  // past participle adjective, not the present participle.
  const PARTICIPLE_ADJECTIVE: Readonly<Record<string, string>> = {
    frustrating: 'frustrated',
    confusing: 'confused',
    interesting: 'interested',
    boring: 'bored',
    exciting: 'excited',
    surprising: 'surprised',
    disappointing: 'disappointed',
    embarrassing: 'embarrassed',
    satisfying: 'satisfied',
    tiring: 'tired',
    worrying: 'worried',
    annoying: 'annoyed',
    frightening: 'frightened',
    amazing: 'amazed',
    exhausting: 'exhausted',
    relaxing: 'relaxed',
    pleasing: 'pleased',
    alarming: 'alarmed',
    inspiring: 'inspired',
    motivating: 'motivated',
    encouraging: 'encouraged',
    discouraging: 'discouraged',
    overwhelming: 'overwhelmed',
  };
  const PARTICIPLE_ADJ_FRAME =
    /\b(make|makes|made|making|keep|keeps|kept|keeping|leave|leaves|left|leaving|find|finds|found|finding|consider|considers|considered|considering)\s+(everyone|everybody|someone|somebody|anyone|anybody|no one|nobody|people|us|me|him|her|them|the\s+[a-z]+|a\s+[a-z]+|an\s+[a-z]+)\s+([a-z]+ing)\b/gi;
  while ((match = PARTICIPLE_ADJ_FRAME.exec(text)) !== null) {
    const adjective = PARTICIPLE_ADJECTIVE[match[3].toLowerCase()];
    if (!adjective) continue;
    candidates.push(
      makeTextCandidate(
        'WORD-PARTICIPLE-ADJ-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]} ${match[2]} ${matchCase(match[3], adjective)}`,
        0.98,
        'WORD',
        `The object complement describes the object's state: "${adjective}", not "${match[3]}".`
      )
    );
  }

  // "makes me feel happily" -> "feel happy": a copular verb takes a
  // predicative adjective. Manner readings ("look carefully at") are guarded.
  const COPULA_ADVERB: Readonly<Record<string, string>> = {
    happily: 'happy',
    sadly: 'sad',
    angrily: 'angry',
    carefully: 'careful',
    quickly: 'quick',
    slowly: 'slow',
    nicely: 'nice',
    quietly: 'quiet',
    loudly: 'loud',
    seriously: 'serious',
    calmly: 'calm',
    tiredly: 'tired',
    nervously: 'nervous',
    confidently: 'confident',
    patiently: 'patient',
    politely: 'polite',
    honestly: 'honest',
    clearly: 'clear',
    strongly: 'strong',
    weakly: 'weak',
  };
  const COPULA_ADVERB_RX =
    /\b(feel|feels|felt|look|looks|looked|seem|seems|seemed|appear|appears|appeared|become|becomes|became|sound|sounds|sounded|remain|remains|remained|stay|stays|stayed|grow|grows|grew|turn|turns|turned)\s+([a-z]+ly)\b/gi;
  while ((match = COPULA_ADVERB_RX.exec(text)) !== null) {
    const adjective = COPULA_ADVERB[match[2].toLowerCase()];
    if (!adjective) continue;
    const after = text.slice(match.index + match[0].length);
    if (/^\s+(?:at|for|into|through|around|under|over|to|with|about|on|in)\b/i.test(after)) {
      continue;
    }
    if (/^\s+[A-Za-z]/.test(after)) continue;
    candidates.push(
      makeTextCandidate(
        'BC-ADV-COPULA-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[1]} ${matchCase(match[2], adjective)}`,
        0.98,
        'ADV',
        `The copular verb "${match[1]}" takes the predicative adjective "${adjective}", not the adverb "${match[2]}".`
      )
    );
  }

  // "smaller than our" -> "smaller than ours": an elliptical comparison takes
  // the possessive pronoun. A following noun keeps the determiner.
  const POSSESSIVE_PRONOUN: Readonly<Record<string, string>> = {
    our: 'ours',
    your: 'yours',
    their: 'theirs',
    her: 'hers',
    his: 'his',
    my: 'mine',
  };
  const THAN_POSSESSIVE = /\bthan\s+(our|your|their|her|his|my)\b/gi;
  while ((match = THAN_POSSESSIVE.exec(text)) !== null) {
    const target = POSSESSIVE_PRONOUN[match[1].toLowerCase()];
    if (!target || target === match[1].toLowerCase()) continue;
    const after = text.slice(match.index + match[0].length);
    if (/^\s+[A-Za-z]/.test(after)) continue;
    candidates.push(
      makeTextCandidate(
        'PRON-POSS-PRONOUN-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `${match[0].slice(0, match[0].length - match[1].length)}${matchCase(match[1], target)}`,
        0.98,
        'PRON',
        `The elliptical comparison ends in the possessive pronoun "${target}", not the determiner "${match[1]}".`
      )
    );
  }

  return candidates;
}

/** Tense frames: be + agree, past-time verbs, present perfect + past time, by the time, reported perfect. */
function addTenseFrameCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  // "and then begun to review" -> "and then began to review". A narrative
  // "then" introduces a finite past verb, not a participle.
  const THEN_PARTICIPLE = /\b(and\s+then|then)\s+([a-z]+)\b/gi;
  while ((match = THEN_PARTICIPLE.exec(text)) !== null) {
    const past = PARTICIPLE_TO_PAST[match[2].toLowerCase()];
    if (!past || past === match[2].toLowerCase()) continue;
    const replacement = `${match[1]} ${matchCase(match[2], past)}`;
    candidates.push(
      makeTextCandidate(
        'TNS-PARTICIPLE-PAST-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'TNS',
        `The narrative "then" takes the simple past "${past}", not the participle "${match[2]}".`
      )
    );
  }

  // "I am agree with you." -> "I agree with you."
  const BE_AGREE = /\b(am|is|are|was|were)\s+(agree|disagree)\b/gi;
  while ((match = BE_AGREE.exec(text)) !== null) {
    candidates.push(
      makeTextCandidate(
        'SYN-BE-AGREE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        match[2],
        0.99,
        'SYN',
        `"${match[1]}" cannot precede the main verb "${match[2]}"; use "${match[2]}" alone.`
      )
    );
  }

  // Past-time adverbial or past-framed initial subordinate clause:
  // "Last week, the team conduct ..." -> "conducted";
  // "After they corrected the labels, the results become ..." -> "became".
  const CLAUSE_BREAK = new Set([
    'while', 'whereas', 'but', 'although', 'though', 'because', 'if', 'when',
    'since', 'as', 'and', 'yet', 'so',
  ]);
  const clauseBounds = (terms: Term[], index: number): { start: number; end: number } => {
    let start = 0;
    let end = terms.length;
    for (let k = index - 1; k >= 0; k--) {
      const term = terms[k];
      if (/[;:]/.test(term.post ?? '') || CLAUSE_BREAK.has(term.normal)) {
        start = k + 1;
        break;
      }
    }
    for (let k = index + 1; k < terms.length; k++) {
      const previous = terms[k - 1];
      if (/[;:]/.test(previous.post ?? '') || CLAUSE_BREAK.has(terms[k].normal)) {
        end = k;
        break;
      }
    }
    return { start, end };
  };
  for (const sentence of sentences) {
    const pastSubordinate = hasPastInitialSubordinateClause(sentence);
    if (!pastSubordinate && !PAST_TIME_ADVERBIAL.test(sentence.text)) continue;
    let clauseStart = sentence.start;
    if (pastSubordinate) {
      const comma = sentence.text.indexOf(',');
      if (comma < 0) continue;
      clauseStart = sentence.start + comma + 1;
    }
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      if (term.start < clauseStart) continue;
      if (!pastSubordinate) {
        const bounds = clauseBounds(terms, i);
        const clauseText = sentence.text.slice(
          terms[bounds.start]?.start - sentence.start,
          (terms[bounds.end - 1]?.end ?? sentence.end) - sentence.start
        );
        if (!PAST_TIME_ADVERBIAL.test(clauseText)) continue;
      }
      if (!hasTag(term, 'Verb') || isPastTense(term) || isGerund(term)) continue;
      if (hasTag(term, 'Participle') || hasTag(term, 'Passive')) continue;
      if (!hasTag(term, 'PresentTense') && !hasTag(term, 'Infinitive')) continue;
      const lower = term.normal;
      if (/ing$/i.test(lower)) continue;
      if (
        MODALS.has(lower) ||
        ['be', 'been', 'being', 'am', 'is', 'are', 'was', 'were', 'has', 'have', 'had', 'do', 'does', 'did'].includes(lower)
      ) {
        continue;
      }
      let governed = false;
      for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
        const previous = terms[j];
        if (
          ['not', 'never', 'also', 'always', 'often', 'usually', 'really', 'still', 'just'].includes(
            previous.normal
          )
        ) {
          continue;
        }
        // Skip the object between a causative/perception verb and its bare
        // infinitive: "yesterday she let him leave at noon".
        if (
          ['me', 'him', 'her', 'us', 'them', 'you', 'it'].includes(previous.normal) ||
          hasTag(previous, 'Determiner') ||
          hasTag(previous, 'Possessive')
        ) {
          continue;
        }
        if (
          previous.normal === 'to' ||
          MODALS.has(previous.normal) ||
          ['do', 'does', 'did', 'has', 'have', 'had', 'is', 'are', 'was', 'were', 'be', 'been', 'being'].includes(
            previous.normal
          ) ||
          // Bare-infinitive complements after causatives/perception verbs stay
          // in the base form even in a past-time frame.
          ['let', 'lets', 'make', 'makes', 'made', 'help', 'helps', 'helped', 'see', 'saw', 'hear', 'heard', 'watch', 'watched'].includes(
            previous.normal
          )
        ) {
          governed = true;
        }
        break;
      }
      if (governed) continue;
      let underSubordinator = false;
      for (let j = 0; j < i; j++) {
        const earlier = terms[j];
        if (earlier.start < clauseStart) continue;
        if (PAST_FRAME_SUBORDINATORS.has(earlier.normal)) {
          underSubordinator = true;
          break;
        }
      }
      if (underSubordinator) continue;
      const info = presentVerbInfo(term.text);
      if (!info) continue;
      const past = baseToPastTense(info.base);
      if (!past || past === lower) continue;
      // A regular "-ed" inflection that is not a real word means the "verb" is
      // a noun the tagger misread ("taught us grammar last year" -> *grammared).
      // Irregular pasts ("went", "taught") are words and are never blocked.
      if (/ed$/.test(past) && !isKnownWord(past)) continue;
      const replacement = matchCase(term.text, past);
      if (replacement === term.text) continue;
      candidates.push(
        makeCandidate(
          'TNS-PAST-FRAME-001',
          term,
          replacement,
          0.98,
          'TNS',
          `The past-time frame requires the past tense "${past}", not "${term.text}".`
        )
      );
    }
  }

  // "She has finished the report yesterday." -> "She finished the report yesterday."
  // But never after a perfect modal: "would have failed" is already correct.
  const MODAL_PERFECT_BEFORE =
    /\b(?:would|could|should|may|might|must|can|will|shall)\b(?:\s+(?:not|never|also|already|just|still|only|even|perhaps|probably|certainly|definitely|likely|maybe|simply|actually|really|always|often|sometimes|usually))?\s*$/i;
  for (const sentence of sentences) {
    const timeOffsets: number[] = [];
    const timeRegex = new RegExp(DEFINITE_PAST_TIME.source, 'gi');
    let timeMatch: RegExpExecArray | null;
    while ((timeMatch = timeRegex.exec(sentence.text)) !== null) {
      timeOffsets.push(sentence.start + timeMatch.index);
    }
    if (timeOffsets.length === 0) continue;
    const HAS_HAVE = /\b(has|have)\s+(not\s+)?([a-z]+)\b/gi;
    while ((match = HAS_HAVE.exec(sentence.text)) !== null) {
      if (match[2]) continue;
      if (MODAL_PERFECT_BEFORE.test(sentence.text.slice(0, match.index))) continue;
      // A past-time marker in a subordinate clause ("even though the deadline
      // passed two days ago") does not anchor the main-clause perfect.
      const clause = clauseBoundsForAnchor(
        sentence.terms,
        sentence.start,
        sentence.end,
        sentence.start + match.index
      );
      if (!timeOffsets.some((offset) => offset >= clause.start && offset < clause.end)) {
        continue;
      }
      const participle = match[3].toLowerCase();
      if (participle === 'been' || participle === 'being') continue;
      // "have laid there since" is the perfect of intransitive "lie" ("have
      // lain"), and a "since" duration is not closed by a past-time marker in
      // a coordinated clause ("He laid down yesterday, and ... since").
      if (
        participle === 'laid' &&
        /^\s+(?:there|here|down|on\s|in\s|at\s)/i.test(
          sentence.text.slice(match.index + match[0].length)
        )
      ) {
        continue;
      }
      if (/\bsince\b/i.test(sentence.text.slice(match.index + match[0].length))) continue;
      if (!isParticipleLike(participle)) continue;
      const past = PARTICIPLE_TO_PAST[participle] ?? (participle.endsWith('ed') ? participle : baseToPastTense(participle));
      if (!past) continue;
      const start = sentence.start + match.index;
      const end = start + match[0].length;
      const original = text.slice(start, end);
      const replacement = matchCase(match[3], past);
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-PRESENT-PERFECT-PAST-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'TNS',
          `A definite past-time adverbial requires the simple past "${replacement}", not the present perfect "${match[1]} ${match[3]}".`
        )
      );
    }
  }

  // "By the time we arrived, the meeting already started." -> "had already started".
  for (const sentence of sentences) {
    if (!/^\s*By the time\b/i.test(sentence.text)) continue;
    const comma = sentence.text.indexOf(',');
    if (comma < 0) continue;
    const commaOffset = sentence.start + comma;
    const terms = sentence.terms;
    const clauseBefore = terms.filter((term) => term.end <= commaOffset);
    const priorPast = clauseBefore.some(
      (term) =>
        isPastTense(term) ||
        hasTag(term, 'PastTense') ||
        ['was', 'were', 'had', 'did'].includes(term.normal)
    );
    if (!priorPast) continue;
    const alreadyIndex = terms.findIndex(
      (term) => term.normal === 'already' && term.start > commaOffset
    );
    if (alreadyIndex <= 0) continue;
    const already = terms[alreadyIndex];
    const previous = terms[alreadyIndex - 1];
    if (['had', 'has', 'have'].includes(previous.normal)) continue;
    const verb = terms[alreadyIndex + 1];
    if (!verb) continue;
    if (!(isPastTense(verb) || hasTag(verb, 'PastTense') || hasTag(verb, 'Participle'))) continue;
    if (!terms.some((term) => term.start > commaOffset && term.end <= already.start)) continue;
    const start = already.start;
    const end = verb.end;
    const original = text.slice(start, end);
    const replacement = `had ${original}`;
    candidates.push(
      makeTextCandidate(
        'TNS-PAST-PERFECT-BY-TIME-001',
        start,
        end,
        original,
        replacement,
        0.98,
        'TNS',
        `"By the time" plus a past clause requires the past perfect "${replacement}".`
      )
    );
  }

  // "until it will finish the review" -> "until it finishes the review".
  // A future time clause takes the present tense, not "will".
  const TIME_SUBORDINATORS = new Set([
    'until', 'unless', 'before', 'after', 'when', 'once', 'till', 'whenever',
  ]);
  const matchTimeSubordinator = (terms: Term[], i: number): number | null => {
    const first = terms[i]?.normal;
    if (!first) return null;
    if (TIME_SUBORDINATORS.has(first)) return i;
    const next1 = terms[i + 1]?.normal;
    const next2 = terms[i + 2]?.normal;
    const next3 = terms[i + 3]?.normal;
    if (first === 'as' && next1 === 'soon' && next2 === 'as') return i + 2;
    if ((first === 'as' || first === 'so') && next1 === 'long' && next2 === 'as') return i + 2;
    if (
      (first === 'provided' || first === 'providing' || first === 'supposing' || first === 'assuming') &&
      next1 === 'that'
    ) {
      return i + 1;
    }
    if (first === 'on' && next1 === 'condition' && next2 === 'that') return i + 2;
    if (first === 'even' && next1 === 'if') return i + 1;
    if (first === 'in' && next1 === 'case') return i + 1;
    void next3;
    return null;
  };
  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 0; i < terms.length; i++) {
      const subEnd = matchTimeSubordinator(terms, i);
      if (subEnd === null) continue;
      let j = subEnd + 1;
      while (
        j < terms.length &&
        (hasTag(terms[j], 'Adverb') ||
          hasTag(terms[j], 'Determiner') ||
          hasTag(terms[j], 'Adjective'))
      ) {
        j++;
      }
      const subject = terms[j];
      if (!subject || !(hasTag(subject, 'Noun') || hasTag(subject, 'Pronoun'))) continue;
      let k = j + 1;
      while (k < terms.length && hasTag(terms[k], 'Adverb')) k++;
      if (!terms[k] || terms[k].normal !== 'will') continue;
      const verb = terms[k + 1];
      if (!verb || !hasTag(verb, 'Verb') || isGerund(verb) || isPastTense(verb)) continue;
      const subjectInfo = findSubject(terms, k);
      if (!subjectInfo || subjectInfo.agreement === 'unknown') continue;
      let target: string | undefined;
      if (verb.normal === 'be') {
        // "unless appropriate measures will be taken" -> "are taken":
        // choose the present copula from the subject rather than a base form.
        target = agreeVerb('be', subjectInfo.agreement, subjectInfo.person);
      } else {
        const info = presentVerbInfo(verb.text);
        if (!info || info.agreement !== 'non-third-singular') continue;
        target = agreeVerb(info.base, subjectInfo.agreement, subjectInfo.person);
      }
      if (!target) continue;
      const start = terms[k].start;
      const end = verb.end;
      const original = text.slice(start, end);
      candidates.push(
        makeTextCandidate(
          'TNS-FUTURE-TIME-CLAUSE-001',
          start,
          end,
          original,
          matchCase(verb.text, target),
          0.98,
          'TNS',
          `A future time clause after "${terms[i].text}" takes the present tense "${target}", not "will ${verb.text}".`
        )
      );
    }
  }

  // "The meeting already started by the time we arrived" -> "had already
  // started". The main clause may precede the "by the time" clause.
  for (const sentence of sentences) {
    const terms = sentence.terms;
    for (let i = 0; i < terms.length - 2; i++) {
      if (terms[i].normal !== 'by' || terms[i + 1].normal !== 'the' || terms[i + 2].normal !== 'time') {
        continue;
      }
      const alreadyIndex = terms.findIndex(
        (term, index) => index < i && term.normal === 'already'
      );
      if (alreadyIndex <= 0) continue;
      const previous = terms[alreadyIndex - 1];
      if (['had', 'has', 'have'].includes(previous.normal)) continue;
      const verb = terms[alreadyIndex + 1];
      if (!verb) continue;
      if (!(isPastTense(verb) || hasTag(verb, 'PastTense') || hasTag(verb, 'Participle'))) continue;
      // The subordinate clause must itself be past-framed.
      const byClausePast = terms
        .slice(i + 3)
        .some(
          (term) =>
            isPastTense(term) ||
            hasTag(term, 'PastTense') ||
            ['was', 'were', 'had', 'did'].includes(term.normal)
        );
      if (!byClausePast) continue;
      const already = terms[alreadyIndex];
      const start = already.start;
      const end = verb.end;
      const original = text.slice(start, end);
      const replacement = `had ${original}`;
      candidates.push(
        makeTextCandidate(
          'TNS-PAST-PERFECT-BY-TIME-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'TNS',
          `An earlier event before "by the time ..." requires the past perfect "${replacement}".`
        )
      );
    }
  }

  // "The analyst explained that she has forgotten ..." -> "had forgotten";
  // "Neither the professor nor his assistants were aware that the meeting has
  // been postponed." -> "had been postponed". Present-frame "is aware that ..."
  // has no past reporting frame and is left alone.
  const REPORTED_PERFECT =
    /\b(?:(said|explained|stated|reported|claimed|mentioned|noted|argued|admitted|announced|confirmed|added|realized|realised|believed|thought|told|insisted|suggested|knew|learned|learnt|remembered|noticed|discovered)|(was|were)\s+aware)\s+(?:(?:me|us|him|her|them|you)\s+)?that\s+((?:[A-Za-z][A-Za-z'-]*\s+){0,3}[A-Za-z][A-Za-z'-]*)\s+(has|have)\s+(not\s+)?([a-z]+)\b/gi;
  while ((match = REPORTED_PERFECT.exec(text)) !== null) {
    const frame = match[1] ?? `${match[2]} aware`;
    const participle = match[6].toLowerCase();
    if (!isParticipleLike(participle)) continue;
    const auxOffset = match[0].search(/\b(?:has|have)\b/i);
    if (auxOffset < 0) continue;
    const start = match.index + auxOffset;
    const end = match.index + match[0].length;
    const original = text.slice(start, end);
    const replacement = original.replace(/^(has|have)\b/i, (token) => matchCase(token, 'had'));
    if (replacement === original) continue;
    candidates.push(
      makeTextCandidate(
        'TNS-REPORTED-PERFECT-001',
        start,
        end,
        original,
        replacement,
        0.98,
        'TNS',
        `A past reporting frame ("${frame}") backshifts the present perfect to the past perfect "${replacement}".`
      )
    );
  }

  return candidates;
}

/** Tense backshift and past-frame families (P2). */
function addBackshiftCandidates(
  text: string,
  sentences: Sentence[]
): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;

  const isPastFrameVerb = (term: Term): boolean =>
    isPastTense(term) || ['was', 'were', 'had', 'did'].includes(term.normal);

  for (const sentence of sentences) {
    const terms = sentence.terms;

    // "Yesterday, I went to the university because I have an important
    // meeting." -> "because I had an important meeting."
    if (hasPastTimeFrame(sentence)) {
      const PAST_FRAME_HAVE =
        /\b(because)\s+((?:I|you|he|she|it|we|they)|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+[A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*)?)\s+(have|has)\s+([A-Za-z][A-Za-z'-]*)\b/gi;
      while ((match = PAST_FRAME_HAVE.exec(sentence.text)) !== null) {
        const following = match[4].toLowerCase();
        if (
          [
            'to', 'been', 'had', 'got', 'never', 'not', 'already', 'just',
            'always', 'ever', 'also',
          ].includes(following) ||
          isParticipleLike(following)
        ) {
          continue;
        }
        const aux = match[3];
        const nextPos = match[0].length - match[4].length;
        const auxOffset = match[0].toLowerCase().lastIndexOf(aux.toLowerCase(), nextPos);
        if (auxOffset < 0) continue;
        const start = sentence.start + match.index + auxOffset;
        const end = start + aux.length;
        const original = text.slice(start, end);
        const replacement = matchCase(original, 'had');
        if (replacement === original) continue;
        candidates.push(
          makeTextCandidate(
            'TNS-PAST-FRAME-HAVE-001',
            start,
            end,
            original,
            replacement,
            0.98,
            'TNS',
            `A past-time frame requires the past possessive "had", not "${original}".`
          )
        );
      }
    }

    // "the changes that have been made" after a past matrix clause ->
    // "the changes that had been made".
    const matrixPastBefore = (index: number): boolean =>
      terms.some((term, termIndex) => termIndex < index && isPastFrameVerb(term)) ||
      hasPastTimeFrame(sentence);
    for (let i = 1; i < terms.length - 2; i++) {
      const relative = terms[i];
      if (!['that', 'which'].includes(relative.normal)) continue;
      if (relative.normal === 'that' && !isRelativeThatPronoun(terms, i)) continue;
      const antecedent = terms[i - 1];
      if (!hasTag(antecedent, 'Noun') && !hasTag(antecedent, 'ProperNoun')) continue;
      if (hasTag(antecedent, 'Pronoun') || hasTag(antecedent, 'Verb')) continue;
      const aux = terms[i + 1];
      if (!aux || !['have', 'has'].includes(aux.normal)) continue;
      let j = i + 2;
      if (terms[j]?.normal === 'not') j++;
      const participle = terms[j];
      if (!participle || !isParticipleLike(participle.normal)) continue;
      if (!matrixPastBefore(i)) continue;
      const original = text.slice(aux.start, aux.end);
      const replacement = matchCase(original, 'had');
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-RELATIVE-PAST-PERFECT-001',
          aux.start,
          aux.end,
          original,
          replacement,
          0.98,
          'TNS',
          `A past matrix clause backshifts the relative-clause present perfect to the past perfect "${replacement}".`
        )
      );
    }

    // "told me that he doesn't understand" -> "didn't understand".
    const REPORTED_DONT =
      /\b(told|said|asked|explained|thought|knew|realized|realised|noticed|remembered|learned|learnt|discovered|insisted|suggested|admitted|claimed|believed)\s+(?:(?:me|us|him|her|them|you)\s+)?that\s+((?:I|you|he|she|it|we|they)|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+[A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*)?)\s+(don['’]t|doesn['’]t)\b/gi;
    while ((match = REPORTED_DONT.exec(sentence.text)) !== null) {
      const aux = match[3];
      // Habitual/generic present tense after a past reporting verb ("told me
      // that she doesn't ever submit ...") is valid and must stay present.
      const after = sentence.text.slice(match.index + match[0].length);
      if (
        /^\s+(?:ever|always|usually|often|sometimes|never|normally|regularly|generally|still)\b/i.test(
          after
        )
      ) {
        continue;
      }
      const start = sentence.start + match.index + match[0].lastIndexOf(aux);
      const end = start + aux.length;
      const original = text.slice(start, end);
      const replacement = matchCase(original, "didn't");
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-REPORTED-DONT-001',
          start,
          end,
          original,
          replacement,
          0.99,
          'TNS',
          `A past reporting frame requires "didn't", not "${original}".`
        )
      );
    }

    // "I left the university feeling that I have learned ..." -> "had learned".
    const PAST_FRAME_PERFECT =
      /\b(feeling|knowing|thinking|realizing|realising|noticing|remembering|admitting)\s+that\s+((?:I|you|he|she|it|we|they)|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+[A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*)?)\s+(have|has)\s+(not\s+)?([a-z]+)\b/gi;
    while ((match = PAST_FRAME_PERFECT.exec(sentence.text)) !== null) {
      const framePos = sentence.start + match.index;
      const pastMain = terms.some(
        (term) => term.start < framePos && isPastFrameVerb(term)
      );
      if (!pastMain && !hasPastTimeFrame(sentence)) continue;
      const participle = match[5].toLowerCase();
      if (!isParticipleLike(participle)) continue;
      const aux = match[3];
      const nextPos = match[0].length - match[5].length;
      const auxOffset = match[0].toLowerCase().lastIndexOf(aux.toLowerCase(), nextPos);
      if (auxOffset < 0) continue;
      const start = sentence.start + match.index + auxOffset;
      const end = start + aux.length;
      const original = text.slice(start, end);
      const replacement = matchCase(original, 'had');
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-PAST-FRAME-PERFECT-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'TNS',
          `A past main clause backshifts the subordinate present perfect to the past perfect "${replacement}".`
        )
      );
    }

    // "The professor promised that he will send ..." -> "would send".
    const REPORTED_FUTURE =
      /\b(promised)\s+(?:(?:me|us|him|her|them|you)\s+)?that\s+((?:I|you|he|she|it|we|they)|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+[A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*)?)\s+(will)\s+([a-z]+)\b/gi;
    while ((match = REPORTED_FUTURE.exec(sentence.text)) !== null) {
      const modal = match[3];
      const basePos = match[0].length - match[4].length;
      const modalOffset = match[0].toLowerCase().lastIndexOf(modal.toLowerCase(), basePos);
      if (modalOffset < 0) continue;
      const start = sentence.start + match.index + modalOffset;
      const end = start + modal.length;
      const original = text.slice(start, end);
      const replacement = matchCase(original, 'would');
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-REPORTED-FUTURE-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'TNS',
          `A past reporting frame backshifts the future modal to "${replacement}".`
        )
      );
    }

    // "as soon as he would return" in a past/future-in-past matrix ->
    // "as soon as he returned".
    const TEMPORAL_WOULD =
      /\b(as soon as|when|after|before|until|once)\s+((?:I|you|he|she|it|we|they)|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+[A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z][A-Za-z'-]*)?)\s+(would)\s+([a-z]+)\b/gi;
    while ((match = TEMPORAL_WOULD.exec(sentence.text)) !== null) {
      const connectorAbs = sentence.start + match.index;
      const matrixIsPast = terms.some(
        (term) =>
          term.end <= connectorAbs &&
          (isPastFrameVerb(term) || term.normal === 'would')
      );
      if (!matrixIsPast) continue;
      const base = match[4].toLowerCase();
      if (!/^[a-z]+$/.test(base) || base.length < 2) continue;
      let past = simplePast(base);
      if (base === 'be') {
        const subject = match[2].toLowerCase();
        past =
          ['i', 'he', 'she', 'it'].includes(subject) ||
          /^(?:the|a|an|this|that|my|your|his|her|its)\b/.test(subject)
            ? 'was'
            : 'were';
      }
      const modal = match[3];
      const basePos = match[0].length - match[4].length;
      const modalOffset = match[0].toLowerCase().lastIndexOf(modal.toLowerCase(), basePos);
      if (modalOffset < 0) continue;
      const start = sentence.start + match.index + modalOffset;
      const end = sentence.start + match.index + match[0].length;
      const original = text.slice(start, end);
      const replacement = matchCase(original, past);
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'TNS-TEMPORAL-WOULD-PAST-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'TNS',
          `A past/future-in-past matrix clause takes the simple past "${replacement}" in the temporal clause.`
        )
      );
    }
  }

  return candidates;
}

/** Embedded-relative agreement, distributive "each", reflexives, possessive relatives, and subject "who". */
function addExtendedAgreementCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;
  const AUX_COPULA = new Set(['was', 'were', 'is', 'are', 'has', 'have']);

  for (const sentence of sentences) {
    const terms = sentence.terms;

    // Embedded relative clause agreement:
    // "The reports that the auditor submitted was incomplete." -> "were".
    for (let i = 0; i < terms.length; i++) {
      const verb = terms[i];
      if (!AUX_COPULA.has(verb.normal)) continue;
      let relIndex = -1;
      for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
        const term = terms[j];
        if (RELATIVE_PRONOUNS.has(term.normal)) {
          if (term.normal === 'that' && !isRelativeThatPronoun(terms, j)) continue;
          relIndex = j;
          break;
        }
        const nextStart = j + 1 === i ? verb.start : terms[j + 1].start;
        const gap = sentence.text.slice(term.end - sentence.start, nextStart - sentence.start);
        if (/[.;:!?]/.test(gap)) break;
        if (/,/.test(gap)) break;
      }
      if (relIndex < 0) continue;
      const relative = terms[relIndex];
      if (!['that', 'which', 'who'].includes(relative.normal)) continue;
      let headIndex = relIndex - 1;
      while (headIndex >= 0 && hasTag(terms[headIndex], 'Adjective')) headIndex--;
      if (headIndex < 0) continue;
      const head = terms[headIndex];
      if (!hasTag(head, 'Noun') || hasTag(head, 'Pronoun') || hasTag(head, 'Verb')) continue;
      const plural = isPluralTerm(head) || IRREGULAR_PLURALS.has(head.normal);
      const singular =
        !plural &&
        !isMassNoun(head.normal) &&
        !SINGULAR_LOOKING_PLURALS.has(head.normal) &&
        (hasTag(head, 'Singular') || !hasTag(head, 'Plural'));
      if (!plural && !singular) continue;
      const between = terms.slice(relIndex + 1, i);
      if (between.length === 0) continue;
      // This family targets object relatives with an overt embedded subject
      // ("the reports that the auditor submitted"): the intervening clause has
      // a subject before its verb. In a subject relative ("researchers who
      // completed the study"), the relative pronoun itself is the embedded
      // subject, so the matrix verb is handled by ordinary subject agreement
      // (and must not fight the local "the study were" rule).
      const embeddedVerbIndex = between.findIndex(
        (term) => hasTag(term, 'Verb') || hasTag(term, 'PastTense') || hasTag(term, 'Copula')
      );
      if (embeddedVerbIndex <= 0) continue;
      const hasEmbeddedSubject = between
        .slice(0, embeddedVerbIndex)
        .some((term) => hasTag(term, 'Noun') || hasTag(term, 'Pronoun'));
      if (!hasEmbeddedSubject) continue;
      // When a plural noun immediately precedes the copula/auxiliary, it is the
      // head of the matrix subject NP ("none of the archived records were
      // lost"): its local plural agreement must not be overridden by a distant
      // pre-relative head.
      const localHead = terms[i - 1];
      if (localHead && hasTag(localHead, 'Noun') && isPluralTerm(localHead)) continue;
      // Only change an agreeing copula/auxiliary that actually mismatches the
      // head; a correct verb (or a lexical verb) must be left alone, otherwise
      // repeated passes would oscillate ("was" -> "were" -> "have").
      const expected = plural
        ? { was: 'were', is: 'are', has: 'have' }[verb.normal]
        : { were: 'was', are: 'is', have: 'has' }[verb.normal];
      if (!expected || expected === verb.normal) continue;
      candidates.push(
        makeCandidate(
          'AGR-REL-INTERVENING-001',
          verb,
          matchCase(verb.text, expected),
          0.98,
          'AGR',
          `The ${plural ? 'plural' : 'singular'} head "${head.text}" determines the matrix verb "${expected}" across the intervening relative clause.`
        )
      );
    }

    // Distributive "each/every" + singular noun phrase + base verb:
    // "each team member need" -> "member needs".
    for (let i = 0; i < terms.length; i++) {
      const determiner = terms[i];
      if (determiner.normal !== 'each' && determiner.normal !== 'every') continue;
      const previous = terms[i - 1];
      if (previous && (hasTag(previous, 'Noun') || hasTag(previous, 'Pronoun'))) continue;
      if (terms[i + 1]?.normal === 'of') continue;
      // Mandative subjunctive: "It is essential that every applicant submit a
      // writing sample." The base form is required, not an agreement error.
      const mandative =
        /\b(?:essential|important|necessary|required|recommended|suggested|requested|asked|insisted|demanded|proposed|mandatory|vital|crucial|imperative|advised|ordered|urged|prefer(?:red)?|determined|resolved)\b[^.;]*\bthat\b/i;
      const sentenceTextBefore = sentence.text.slice(0, determiner.start - sentence.start);
      if (mandative.test(sentenceTextBefore) && /\bthat\b[^,.;]*$/i.test(sentenceTextBefore)) continue;
      let lastNoun: Term | null = null;
      for (let j = i + 1; j < Math.min(terms.length, i + 9); j++) {
        const term = terms[j];
        if (/^[.,;:!?]/.test(term.text) || term.normal === 'of') break;
        if (
          term.normal === 'to' ||
          term.normal === 'and' ||
          term.normal === 'or' ||
          RELATIVE_PRONOUNS.has(term.normal) ||
          MODALS.has(term.normal) ||
          ['do', 'does', 'did', 'has', 'have', 'had', 'is', 'are', 'was', 'were', 'be', 'been', 'being'].includes(
            term.normal
          )
        ) {
          break;
        }
        if (hasTag(term, 'Adjective') || hasTag(term, 'Adverb') || hasTag(term, 'Determiner')) continue;
        // Any verb encountered ends the subject noun phrase. Only a base-form
        // verb agreeing with the distributive subject is eligible; a verb in
        // an infinitival "to document" tail must not be reached. The tagger
        // labels "need" after a subject as a noun ("each member need"), so a
        // lexical verb reading plus a base-form inflection is also accepted.
        const info = presentVerbInfo(term.text);
        const verbLike =
          hasTag(term, 'Verb') ||
          hasTag(term, 'Copula') ||
          (!!info &&
            info.agreement === 'non-third-singular' &&
            hasVerbReading(term.normal) &&
            !hasTag(term, 'Adjective'));
        if (verbLike) {
          if (
            info &&
            info.agreement === 'non-third-singular' &&
            hasVerbReading(term.normal) &&
            !hasTag(term, 'Adjective') &&
            lastNoun
          ) {
            // A plural noun after "each/every" is a number error owned by
            // DET-EACH-SINGULAR-001, which singularizes both noun and verb.
            // Singularizing only the verb here ("teachers watches") oscillates
            // with plural-subject agreement rules (EX-LOOP-001).
            if (isCountPlural(lastNoun.normal) && !SINGULAR_LOOKING_PLURALS.has(lastNoun.normal)) {
              break;
            }
            const target = agreeVerb(info.base, 'third-singular', 'third');
            if (target) {
              const start = lastNoun.start;
              const end = term.end;
              const original = text.slice(start, end);
              const replacement =
                original.slice(0, original.length - term.text.length) + matchCase(term.text, target);
              candidates.push(
                makeTextCandidate(
                  'AGR-EACH-SINGULAR-001',
                  start,
                  end,
                  original,
                  replacement,
                  0.98,
                  'AGR',
                  `"${determiner.text}" makes the subject singular, so it takes "${target}".`
                )
              );
            }
          }
          break;
        }
        if (!hasTag(term, 'Noun') && !hasTag(term, 'Pronoun') && !/^[a-z]+$/i.test(term.normal)) break;
        if (hasTag(term, 'Noun') || hasTag(term, 'Pronoun')) lastNoun = term;
      }
    }

    // Plural subject + singular reflexive:
    // "The new employees introduced himself ..." -> "themselves".
    for (let i = 0; i < terms.length; i++) {
      const reflexive = terms[i];
      if (!['himself', 'herself', 'itself'].includes(reflexive.normal)) continue;
      if (!hasTag(reflexive, 'Reflexive') && !hasTag(reflexive, 'Pronoun')) continue;
      let verbIndex = -1;
      for (let j = i - 1; j >= 0; j--) {
        const term = terms[j];
        if (hasTag(term, 'Verb') || hasTag(term, 'PastTense') || hasTag(term, 'Copula')) {
          verbIndex = j;
          break;
        }
        if (hasTag(term, 'Preposition') || hasTag(term, 'Conjunction')) break;
      }
      if (verbIndex < 0) continue;
      const subject = findSubject(terms, verbIndex);
      if (!subject || subject.number !== 'plural') continue;
      const target =
        subject.person === 'first'
          ? 'ourselves'
          : subject.person === 'second'
            ? 'yourselves'
            : 'themselves';
      if (target === reflexive.normal) continue;
      candidates.push(
        makeCandidate(
          'PRON-REFLEXIVE-AGR-001',
          reflexive,
          matchCase(reflexive.text, target),
          0.98,
          'PRON',
          `The plural subject "${subject.head.text}" requires the reflexive "${target}".`
        )
      );
    }

    // Possessive relative determiner:
    // "The book which cover is torn ..." -> "whose cover";
    // "an institution that its main objective is ..." -> "whose main objective is".
    for (let i = 1; i < terms.length; i++) {
      const relative = terms[i];
      if (!['which', 'that'].includes(relative.normal)) continue;
      if (relative.normal === 'that' && !isRelativeThatPronoun(terms, i)) continue;
      const antecedent = terms[i - 1];
      if (
        !hasTag(antecedent, 'Noun') &&
        !hasTag(antecedent, 'ProperNoun')
      ) {
        continue;
      }
      if (hasTag(antecedent, 'Pronoun') || hasTag(antecedent, 'Verb')) continue;

      // Relative pronoun + resumptive possessive determiner:
      // "an institution that its main objective is ..." -> "whose main objective is".
      const possessive = terms[i + 1];
      if (
        possessive &&
        ['its', 'their', 'his', 'her', 'my', 'our', 'your'].includes(possessive.normal) &&
        (hasTag(possessive, 'Possessive') ||
          hasTag(possessive, 'Pronoun') ||
          hasTag(possessive, 'Determiner'))
      ) {
        let j = i + 2;
        while (j < terms.length && hasTag(terms[j], 'Adjective')) j++;
        const noun = terms[j];
        const verb = terms[j + 1];
        if (!noun || !verb) continue;
        if (!hasTag(noun, 'Noun') || hasTag(noun, 'Verb') || hasTag(noun, 'Adjective')) continue;
        if (hasTag(noun, 'Adverb') || hasTag(noun, 'Pronoun') || hasTag(noun, 'Determiner')) continue;
        const finite =
          ['is', 'are', 'was', 'were', 'has', 'have', 'had', 'does', 'do', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must'].includes(
            verb.normal
          ) ||
          hasTag(verb, 'Verb') ||
          hasTag(verb, 'Copula') ||
          hasTag(verb, 'Auxiliary');
        if (!finite) continue;
        candidates.push(
          makeTextCandidate(
            'PRON-WHOSE-REL-001',
            relative.start,
            possessive.end,
            text.slice(relative.start, possessive.end),
            matchCase(relative.text, 'whose'),
            0.98,
            'PRON',
            `The relative clause needs the possessive determiner "whose" before "${noun.text}".`
          )
        );
        continue;
      }

      const noun = terms[i + 1];
      const verb = terms[i + 2];
      if (!noun || !verb) continue;
      if (!hasTag(noun, 'Noun') || hasTag(noun, 'Verb') || hasTag(noun, 'Adjective')) continue;
      if (hasTag(noun, 'Adverb') || hasTag(noun, 'Pronoun') || hasTag(noun, 'Determiner')) continue;
      const finite =
        ['is', 'are', 'was', 'were', 'has', 'have', 'had', 'does', 'do', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must'].includes(
          verb.normal
        ) ||
        hasTag(verb, 'Verb') ||
        hasTag(verb, 'Copula') ||
        hasTag(verb, 'Auxiliary');
      if (!finite) continue;
      candidates.push(
        makeCandidate(
          'PRON-WHOSE-REL-001',
          relative,
          matchCase(relative.text, 'whose'),
          0.98,
          'PRON',
          `The relative clause needs the possessive determiner "whose" before "${noun.text}".`
        )
      );
    }

    // "who's research was widely cited" -> "whose research": before a noun
    // (rather than a verb or gerund), the possessive relative determiner is
    // "whose"; the contraction "who's" = "who is/has" needs a predicate.
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      if (!/^who['\u2019]s$/i.test(term.text)) continue;
      let j = i + 1;
      while (j < terms.length && terms[j].text.trim() === '') j++;
      const next = terms[j];
      if (!next || !hasTag(next, 'Noun') || hasTag(next, 'Gerund')) continue;
      if (hasTag(next, 'Verb') || hasTag(next, 'Adverb')) continue;
      candidates.push(
        makeCandidate(
          'WORD-WHOS-WHOSE-001',
          term,
          matchCase(term.text, 'whose'),
          0.98,
          'WORD',
          `Before the noun "${next.text}", the possessive relative determiner "whose" is required, not "who's".`
        )
      );
    }

    // "Whose going to tell ..." -> "Who's going to tell ...". Before a
    // progressive or perfect verb, "whose" is a possessive determiner and
    // cannot serve as the interrogative subject; the contraction is required.
    const WHOSE_WHOS =
      /\b(Whose|whose)\s+(going\s+to|been|coming(?=\s+(?:here|there|home|back|along|with|to|for|from|on|at|in|tonight|tomorrow|today|soon|now|later|early|late|next|this|by)\b|\s*[.,!?]|\s*$))/g;
    while ((match = WHOSE_WHOS.exec(sentence.text)) !== null) {
      const contraction = match[1][0] === 'W' ? "Who's" : "who's";
      const start = sentence.start + match.index;
      candidates.push(
        makeTextCandidate(
          'WORD-WHOSE-WHOS-001',
          start,
          start + match[0].length,
          match[0],
          `${contraction} ${match[2]}`,
          0.99,
          'WORD',
          `The interrogative subject before "${match[2]}" is the contraction "${contraction}", not the possessive "whose".`
        )
      );
    }

    // Subject relative "whom" + verb:
    // "students whom want to improve" -> "who want". Object questions
    // ("Whom did you ask?", "Whom can I ask?") have the auxiliary before an
    // inverted subject and are handled by the question rule, not here.
    for (let i = 0; i < terms.length; i++) {
      const whom = terms[i];
      if (whom.normal !== 'whom') continue;
      const next = terms[i + 1];
      if (!next) continue;
      if (['do', 'does', 'did'].includes(next.normal)) continue;
      const verbNext =
        hasTag(next, 'Verb') ||
        hasTag(next, 'Copula') ||
        hasTag(next, 'Auxiliary') ||
        MODALS.has(next.normal) ||
        ['has', 'have', 'had', 'is', 'are', 'was', 'were'].includes(next.normal);
      if (!verbNext || hasTag(next, 'Noun')) continue;
      if (
        ['has', 'have', 'had', 'is', 'are', 'was', 'were', ...MODALS].includes(next.normal)
      ) {
        const after = terms[i + 2];
        if (
          after &&
          (hasTag(after, 'Pronoun') || (hasTag(after, 'Noun') && !hasTag(after, 'Verb')))
        ) {
          continue;
        }
      }
      const start = whom.start;
      const end = next.end;
      const original = text.slice(start, end);
      const replacement = original.replace(/^whom/i, (token) => matchCase(token, 'who'));
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          'AGR-PRON-CASE-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'AGR',
          `"Who" is the subject of "${next.text}", so the subjective case is required.`
        )
      );
    }
  }

  return candidates;
}

const VERB_TO_NOUN_FORMS: Readonly<Record<string, string>> = Object.freeze({
  decide: 'decision',
  choose: 'choice',
  describe: 'description',
  explain: 'explanation',
  propose: 'proposal',
  approve: 'approval',
  refuse: 'refusal',
  arrive: 'arrival',
  intend: 'intention',
  discuss: 'discussion',
  succeed: 'success',
  believe: 'belief',
  advise: 'advice',
  practise: 'practice',
});

const NOUN_TO_ADJECTIVE_FORMS: Readonly<Record<string, string>> = Object.freeze({
  logic: 'logical',
  science: 'scientific',
  history: 'historical',
  theory: 'theoretical',
  practice: 'practical',
  energy: 'energetic',
  harmony: 'harmonious',
  enthusiasm: 'enthusiastic',
  success: 'successful',
  care: 'careful',
  truth: 'truthful',
  peace: 'peaceful',
  power: 'powerful',
  meaning: 'meaningful',
  use: 'useful',
  help: 'helpful',
  health: 'healthy',
  danger: 'dangerous',
  mystery: 'mysterious',
  fame: 'famous',
  knowledge: 'knowledgeable',
  comfort: 'comfortable',
  reason: 'reasonable',
  nature: 'natural',
  culture: 'cultural',
  profession: 'professional',
  emotion: 'emotional',
});

function isDeterminerTerm(term: Term): boolean {
  if (
    [
      'a',
      'an',
      'the',
      'this',
      'that',
      'these',
      'those',
      'my',
      'our',
      'their',
      'his',
      'her',
      'its',
      'some',
      'any',
      'no',
      'every',
      'each',
      'another',
    ].includes(term.normal)
  ) {
    return true;
  }
  return hasTag(term, 'Determiner') || hasTag(term, 'Possessive');
}

/** Missing indefinite article, cardinal-direction "the", and noun/adjective word-form pairs. */
function addArticleAndWordFormCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];

  for (const sentence of sentences) {
    const terms = sentence.terms;

    // Missing indefinite article after a copula:
    // "He is honest man ..." -> "He is an honest man ...".
    for (let i = 0; i < terms.length; i++) {
      const copula = terms[i];
      if (!['is', 'are', 'am', 'was', 'were'].includes(copula.normal)) continue;
      const ARTICLE_OR_QUANTIFIER = new Set([
        'a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his',
        'her', 'its', 'our', 'their', 'some', 'any', 'no', 'every', 'each',
        'many', 'much', 'few', 'little', 'several', 'more', 'most', 'less',
        'least', 'lot', 'lots', 'number', 'one', 'two', 'three',
      ]);
      let j = i + 1;
      const modifiers: Term[] = [];
      while (
        j < terms.length &&
        (hasTag(terms[j], 'Adverb') ||
          ['very', 'quite', 'extremely', 'really', 'so', 'too', 'rather', 'fairly', 'remarkably', 'incredibly', 'somewhat'].includes(
            terms[j].normal
          ))
      ) {
        if (
          ARTICLE_OR_QUANTIFIER.has(terms[j].normal) ||
          hasTag(terms[j], 'Determiner') ||
          hasTag(terms[j], 'Possessive')
        ) {
          break;
        }
        modifiers.push(terms[j]);
        j++;
      }
      if (
        j >= terms.length ||
        ARTICLE_OR_QUANTIFIER.has(terms[j].normal) ||
        hasTag(terms[j], 'Determiner') ||
        hasTag(terms[j], 'Possessive')
      ) {
        continue;
      }
      const firstAdjective = terms[j];
      if (!firstAdjective || !hasTag(firstAdjective, 'Adjective')) continue;
      // A predicative past-participle adjective followed by a preposition
      // ("is damaged beyond repair") is not a missing indefinite article.
      if (
        isPastParticipleToken(firstAdjective.normal) &&
        /^\s+(?:beyond|by|with|for|to|at|in|on|from|under|over|after|before|during|without)\b/i.test(
          sentence.text.slice(firstAdjective.end - sentence.start)
        )
      ) {
        continue;
      }
      const gapBeforeAdjective = sentence.text.slice(
        copula.end - sentence.start,
        firstAdjective.start - sentence.start
      );
      if (/[,;:.!?]/.test(gapBeforeAdjective)) continue;
      let k = j;
      let adjectiveCount = 0;
      while (k < terms.length && hasTag(terms[k], 'Adjective') && adjectiveCount < 3) {
        const previousAdjective = terms[k - 1];
        if (
          previousAdjective &&
          /[,;:.!?]/.test(sentence.text.slice(previousAdjective.end - sentence.start, terms[k].start - sentence.start))
        ) {
          break;
        }
        k++;
        adjectiveCount++;
      }
      const noun = terms[k];
      if (!noun || !hasTag(noun, 'Noun') || hasTag(noun, 'Pronoun')) continue;
      // Past-participle adjectives ("is damaged beyond repair") are not nouns.
      if (isPastParticipleToken(noun.normal)) continue;
      if (hasTag(noun, 'Plural') || hasTag(noun, 'ProperNoun') || hasTag(noun, 'Gerund')) continue;
      if (isMassNoun(noun.normal) || isCountPlural(noun.normal)) continue;
      if (UNCOUNTABLE_PREDICATE_NOUNS.has(noun.normal)) continue;
      if (ARTICLE_OR_QUANTIFIER.has(noun.normal)) continue;
      // An unknown token is likely a typo the tagger mislabelled as a noun
      // ("consistent woth the ..."); wait until spelling is repaired.
      if (!spellWord(noun.text).correct) continue;
      if (!hasTag(noun, 'Singular') && hasTag(noun, 'Plural')) continue;
      const gapBeforeNoun = sentence.text.slice(
        terms[k - 1].end - sentence.start,
        noun.start - sentence.start
      );
      if (/[,;:.!?]/.test(gapBeforeNoun)) continue;
      const articleAnchor = modifiers[0] ?? firstAdjective;
      // A superlative ("best student", "tallest girl") takes the definite
      // article "the", not "a/an".
      const superlative = [...modifiers, ...terms.slice(j, k)].some((modifier) =>
        isSuperlativeAdjective(modifier.normal)
      );
      const article = superlative
        ? 'the'
        : expectedIndefiniteArticle(articleAnchor.normal);
      const articleText = matchCase(articleAnchor.text, article);
      const start = articleAnchor.start;
      const end = firstAdjective.end;
      const original = text.slice(start, end);
      const replacement = `${articleText} ${original}`;
      if (replacement === original) continue;
      candidates.push(
        makeTextCandidate(
          superlative ? 'ART-MISSING-DEFINITE-001' : 'ART-MISSING-INDEFINITE-001',
          start,
          end,
          original,
          replacement,
          0.98,
          'ART',
          superlative
            ? `The superlative noun phrase needs the definite article "${articleText}": "${replacement} ${noun.text}".`
            : `The singular countable noun phrase needs the indefinite article "${articleText}": "${replacement} ${noun.text}".`
        )
      );
    }

    // Missing definite article with a cardinal direction:
    // "The sun rises in east every morning." -> "in the east".
    // The same loop is done on the sentence text below.
  }

  const DIRECTION = /\bin\s+(east|west|north|south)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = DIRECTION.exec(text)) !== null) {
    if (match[1] !== match[1].toLowerCase()) continue;
    const after = text.slice(match.index + match[0].length);
    const nextWord = after.match(/^\s+([A-Za-z][A-Za-z-]*)/)?.[1];
    if (nextWord && /^[A-Z]/.test(nextWord)) continue;
    const replacement = `${match[0].slice(0, match[0].length - match[1].length)}the ${match[1]}`;
    candidates.push(
      makeTextCandidate(
        'ART-MISSING-DEFINITE-001',
        match.index,
        match.index + match[0].length,
        match[0],
        replacement,
        0.98,
        'ART',
        `The cardinal direction "${match[1]}" takes the definite article: "${replacement}".`
      )
    );
  }

  for (const sentence of sentences) {
    const terms = sentence.terms;

    // Noun form after a determiner (and optional adjectives):
    // "a unanimous decide" -> "a unanimous decision".
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      const nounForm = VERB_TO_NOUN_FORMS[term.normal];
      if (!nounForm) continue;
      let j = i - 1;
      while (j >= 0 && hasTag(terms[j], 'Adjective')) j--;
      if (j < 0) continue;
      const determiner = terms[j];
      if (!isDeterminerTerm(determiner)) continue;
      // "let her decide", "I saw her leave": "her" is the object of the
      // causative/perception verb, not a possessive determiner, and the bare
      // infinitive must not become a noun ("her decision").
      if (isBareInfinitiveComplement(terms, i)) continue;
      const between = sentence.text.slice(
        determiner.end - sentence.start,
        term.start - sentence.start
      );
      if (/[,;:.!?]/.test(between)) continue;
      const replacement = matchCase(term.text, nounForm);
      if (replacement === term.text) continue;
      candidates.push(
        makeCandidate(
          'WORD-NOUN-FORM-001',
          term,
          replacement,
          0.98,
          'WORD',
          `After "${determiner.text}", the noun form "${nounForm}" is required, not the verb "${term.text}".`
        )
      );
    }

    // Noun -> adjective in a coordinated predicate:
    // "very clear and logic" -> "very clear and logical".
    for (let i = 1; i < terms.length; i++) {
      const term = terms[i];
      const adjectiveForm = NOUN_TO_ADJECTIVE_FORMS[term.normal];
      if (!adjectiveForm || !hasTag(term, 'Noun')) continue;
      if (i < 2) continue;
      const conjunction = terms[i - 1];
      if (!['and', 'but', 'or', 'yet'].includes(conjunction.normal)) continue;
      const previousAdjective = terms[i - 2];
      if (!hasTag(previousAdjective, 'Adjective')) continue;
      let linked = false;
      for (let j = i - 3; j >= 0 && j >= i - 8; j--) {
        const candidate = terms[j];
        if (
          hasTag(candidate, 'Adverb') ||
          ['very', 'quite', 'extremely', 'really', 'so', 'too', 'rather', 'fairly', 'remarkably', 'incredibly', 'somewhat', 'more', 'most', 'less'].includes(
            candidate.normal
          )
        ) {
          continue;
        }
        if (
          ['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being', 'seem', 'seems', 'seemed', 'look', 'looks', 'looked', 'appear', 'appears', 'appeared', 'feel', 'feels', 'felt', 'become', 'becomes', 'became'].includes(
            candidate.normal
          )
        ) {
          linked = true;
        }
        break;
      }
      if (!linked) continue;
      const replacement = matchCase(term.text, adjectiveForm);
      if (replacement === term.text) continue;
      candidates.push(
        makeCandidate(
          'WORD-ADJ-FORM-001',
          term,
          replacement,
          0.98,
          'WORD',
          `Coordinated with the adjective "${previousAdjective.text}", the adjective form "${adjectiveForm}" is required.`
        )
      );
    }
  }

  return candidates;
}

/** Conservative sentence-final period and missing list comma. */
function addPunctuationAndListCandidates(text: string, sentences: Sentence[]): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  let match: RegExpExecArray | null;
  const RATE_WORDS = new Set([
    'day', 'days', 'week', 'weeks', 'month', 'months', 'year', 'years',
    'hour', 'hours', 'minute', 'minutes', 'second', 'seconds', 'time', 'times',
    'moment', 'morning', 'evening', 'night', 'afternoon', 'decade', 'century',
    'while', 'lot', 'bit', 'piece', 'pieces', 'mile', 'miles', 'kilometer',
    'kilometers', 'pound', 'pounds', 'dollar', 'dollars', 'euro', 'euros',
    'percent', 'page', 'pages', 'step', 'steps', 'level', 'levels', 'number',
    'numbers', 'couple', 'few', 'one', 'two', 'three', 'four', 'five',
  ]);

  // Sentence-final period at the end of the text:
  // "Although it was raining, we decided to go for a walk" -> "... walk."
  const trimmedEnd = text.replace(/\s+$/, '');
  if (trimmedEnd.length > 0 && /[A-Za-z]$/.test(trimmedEnd)) {
    const lastSentence = sentences[sentences.length - 1];
    if (lastSentence) {
      const nonSpaceTerms = lastSentence.terms.filter((term) => term.text.trim());
      const lastTerm = nonSpaceTerms[nonSpaceTerms.length - 1];
      const hasVerb = nonSpaceTerms.some(
        (term) => hasTag(term, 'Verb') || hasTag(term, 'Copula') || hasTag(term, 'PastTense')
      );
      if (
        lastTerm &&
        nonSpaceTerms.length >= 4 &&
        hasVerb &&
        lastTerm.end === trimmedEnd.length &&
        /^[A-Za-z][A-Za-z'-]*$/.test(lastTerm.text)
      ) {
        candidates.push(
          makeTextCandidate(
            'PUN-SENTENCE-FINAL-001',
            lastTerm.start,
            lastTerm.end,
            lastTerm.text,
            `${lastTerm.text}.`,
            0.98,
            'PUN',
            'A declarative sentence ends with a period.'
          )
        );
      }
    }
  }

  // Comma splice with a conjunctive adverb:
  // "..., however the sample was small" -> "...; however, the sample was small".
  const CONJUNCTIVE_ADVERB = /,\s*(however|therefore|moreover|nevertheless|consequently|thus|hence)\s+(?!,)/gi;
  while ((match = CONJUNCTIVE_ADVERB.exec(text)) !== null) {
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    if (!/\b(?:is|are|was|were|has|have|had|do|does|did|[a-z]+ed|[a-z]+s)\b/i.test(before)) {
      continue;
    }
    if (
      !/^\s*(?:the|a|an|this|that|these|those|it|they|we|he|she|i|you|there|[A-Z][a-z]+)\b/.test(
        after
      )
    ) {
      continue;
    }
    candidates.push(
      makeTextCandidate(
        'PUN-CONJUNCTIVE-ADVERB-001',
        match.index,
        match.index + match[0].length,
        match[0],
        `; ${match[1].toLowerCase()}, `,
        0.98,
        'PUN',
        `A conjunctive adverb joining two independent clauses takes a semicolon before and a comma after: "; ${match[1].toLowerCase()}, ...".`
      )
    );
  }

  // Missing comma between determiner-led list items:
  // "a designer a developer, and a project manager" -> "a designer, a developer, ...".
  const LIST_MISSING =
    /\b(a|an|the|these|those|my|our|their|his|her|its)\s+([a-z][a-z-]*)\s+(a|an|the|these|those|my|our|their|his|her|its)\s+([a-z][a-z-]*)(?=,\s*(?:and|or)\s+(?:a|an|the|these|those|my|our|their|his|her|its)\b)/gi;
  while ((match = LIST_MISSING.exec(text)) !== null) {
    if (match[1].toLowerCase() !== match[3].toLowerCase()) continue;
    const secondNoun = match[4].toLowerCase();
    if (RATE_WORDS.has(secondNoun)) continue;
    const firstDetIndex = 0;
    const noun1Index = match[0].indexOf(match[2], firstDetIndex + match[1].length);
    if (noun1Index < 0) continue;
    const secondDetIndex = match[0].indexOf(match[3], noun1Index + match[2].length);
    if (secondDetIndex < 0) continue;
    const start = match.index + noun1Index;
    const end = match.index + secondDetIndex + match[3].length;
    const original = text.slice(start, end);
    const replacement = `${match[2]}, ${match[3]}`;
    candidates.push(
      makeTextCandidate(
        'PUN-LIST-COMMA-001',
        start,
        end,
        original,
        replacement,
        0.98,
        'PUN',
        `The list item "${match[4]}" is separated from the previous item by a comma: "${replacement}".`
      )
    );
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
    ...addInfinitiveCandidates(text, sentences),
    ...addPrepositionalToCandidates(text),
    ...addAuxiliaryBaseCandidates(text),
    ...addPassiveParticipleCandidates(text),
    ...addPerfectBaseParticipleCandidates(text, sentences),
    ...addPassiveBaseCandidates(text, sentences),
    ...addProgressiveAuxiliaryCandidates(text, sentences),
    ...addReducedParticipleCandidates(sentences),
    ...addQuestionAgreementCandidates(text, sentences),
    ...addResumptiveCandidates(text, sentences),
    ...addConditionalCandidates(text),
    ...addNegationCandidates(text),
    ...addValencyCandidates(text),
    ...addPrepositionFrameCandidates(text),
    ...addDeterminerCandidates(text, sentences),
    ...addPronounAndRelativeCandidates(text),
    ...addPossessiveFamilyCandidates(text),
    ...addStructureCandidates(text),
    ...addKindRelativeAgreementCandidates(text),
    ...addMidSentenceCapitalizationCandidates(text),
    ...addTenseFrameCandidates(text, sentences),
    ...addBackshiftCandidates(text, sentences),
    ...addExtendedAgreementCandidates(text, sentences),
    ...addArticleAndWordFormCandidates(text, sentences),
    ...addPunctuationAndListCandidates(text, sentences),
    ...addUsageAndFormCandidates(text, sentences),
    ...analyzeCoverageGaps(text, protectedSpans),
  ];
  return dedupeAndFilter(candidates, protectedSpans);
}


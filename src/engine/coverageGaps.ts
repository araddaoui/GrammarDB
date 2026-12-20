/**
 * Targeted broad-coverage gap families.
 *
 * These detectors complement `broadCoverage.ts` for error families that are
 * structural but can be recognised deterministically from the surface frame.
 * Every candidate carries its own rule id so it can be certified and evidenced
 * independently; protected spans are filtered by the caller.
 */
import { CorrectionCandidate } from './types';
import {
  baseFromGerund,
  baseFromIrregular,
  baseFromPresent,
  IRREGULAR_VERBS,
  isCountPlural,
  thirdPersonSingular,
  gerund as toGerund,
} from './morphology';
import {
  IRREGULAR_PLURALS,
  MASS_NOUN_PLURALS,
  SINGULAR_LOOKING_PLURALS,
  isMassNoun,
} from './lexicon';
import { baseToPastTense } from './danglingModifiers';
import { isKnownWord } from './spellcheck';

const IRREGULAR_SINGULAR_TO_PLURAL: Readonly<Record<string, string>> = Object.freeze({
  child: 'children',
  person: 'people',
  man: 'men',
  woman: 'women',
  foot: 'feet',
  tooth: 'teeth',
  mouse: 'mice',
  goose: 'geese',
  phenomenon: 'phenomena',
  criterion: 'criteria',
  analysis: 'analyses',
  thesis: 'theses',
  crisis: 'crises',
  basis: 'bases',
  hypothesis: 'hypotheses',
  datum: 'data',
  medium: 'media',
  index: 'indices',
  appendix: 'appendices',
});

const IRREGULAR_PLURAL_TO_SINGULAR: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    Object.entries(IRREGULAR_SINGULAR_TO_PLURAL).map(([singular, plural]) => [plural, singular])
  )
);

const PROFESSIONS = [
  'teacher',
  'doctor',
  'engineer',
  'student',
  'lawyer',
  'nurse',
  'professor',
  'writer',
  'scientist',
  'manager',
  'author',
  'artist',
  'researcher',
  'pilot',
  'farmer',
  'driver',
  'chef',
  'dentist',
  'architect',
  'journalist',
  'singer',
  'actor',
  'accountant',
  'consultant',
  'assistant',
  'clerk',
  'secretary',
  'technician',
  'mechanic',
  'soldier',
  'officer',
  'judge',
  'minister',
  'priest',
  'translator',
  'interpreter',
  'editor',
  'publisher',
  'critic',
  'poet',
  'painter',
  'musician',
  'dancer',
  'athlete',
  'player',
  'coach',
  'guide',
  'tourist',
  'guest',
  'host',
  'friend',
  'neighbour',
  'neighbor',
  'colleague',
  'parent',
  'man',
  'woman',
  'person',
];

const BASE_VERBS = new Set([
  'go', 'do', 'make', 'take', 'get', 'give', 'have', 'see', 'come', 'know',
  'think', 'say', 'tell', 'ask', 'use', 'find', 'want', 'need', 'try', 'leave',
  'call', 'work', 'read', 'write', 'play', 'study', 'eat', 'drink', 'buy',
  'bring', 'send', 'put', 'keep', 'let', 'begin', 'start', 'stop', 'help',
  'show', 'hear', 'feel', 'become', 'seem', 'look', 'move', 'live', 'believe',
  'hold', 'turn', 'follow', 'change', 'create', 'explain', 'discuss', 'mention',
  'consider', 'avoid', 'finish', 'enjoy', 'mind', 'continue', 'include',
  'require', 'allow', 'permit', 'recommend', 'suggest', 'decide', 'plan', 'hope',
  'expect', 'learn', 'teach', 'understand', 'speak', 'talk', 'walk', 'run',
  'sit', 'stand', 'open', 'close', 'pay', 'meet', 'visit', 'travel', 'arrive',
  'accept', 'refuse', 'agree', 'disagree', 'prepare', 'present', 'publish',
  'revise', 'review', 'check', 'test', 'analyse', 'analyze', 'collect', 'attend', 'rewrite', 'redo', 'overcome', 'be', 'discuss', 'recommend', 'publish', 'present', 'apply', 'improve', 'develop', 'increase', 'reduce', 'remain', 'continue', 'achieve', 'become', 'receive', 'provide', 'require', 'suggest', 'agree', 'refuse',
  'interrupt', 'postpone', 'deny', 'risk', 'delay', 'admit', 'resist', 'tolerate',
  'miss', 'mention', 'appreciate', 'quit', 'practise', 'practice', 'complain',
  'wait', 'smoke', 'swim', 'sing', 'dance', 'cook', 'drive', 'watch', 'listen',
  'borrow', 'lend', 'repeat', 'answer', 'respond', 'reply', 'succeed', 'complete',
  'escape', 'invite', 'join', 'celebrate', 'participate', 'contribute', 'volunteer',
  'donate', 'organize', 'organise', 'protect', 'save', 'spend', 'waste', 'forget',
  'remember', 'choose', 'promise', 'offer', 'manage', 'fail', 'pretend', 'claim',
  'tend', 'hesitate', 'struggle', 'insist', 'wake',
]);

const PERCEPTION_OR_COPULA_VERBS = new Set([
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'has', 'have', 'had', 'does', 'do', 'did',
  'this', 'that', 'these', 'those', 'us', 'as', 'his', 'its',
  'looks', 'seems', 'sounds', 'feels', 'tastes', 'smells', 'appears',
  'becomes', 'gets', 'stays', 'remains', 'grows', 'turns', 'proves',
]);

const OBJECT_TO_SUBJECT_PRONOUN: Readonly<Record<string, string>> = Object.freeze({
  him: 'he',
  her: 'she',
  me: 'I',
  us: 'we',
  them: 'they',
});

const FINITE_VERB_FORMS = new Set([
  'wrote', 'went', 'came', 'began', 'saw', 'took', 'gave', 'made', 'found',
  'knew', 'thought', 'told', 'left', 'felt', 'became', 'showed', 'had', 'was',
  'were', 'is', 'are', 'do', 'does', 'did', 'will', 'would', 'can', 'could',
  'should', 'must', 'may', 'might', 'has', 'have',
]);

const GENERIC_ABSTRACT_NOUNS = [
  'knowledge', 'life', 'happiness', 'freedom', 'health', 'education',
];

/** Common uncountable nouns not covered by the shared mass-noun table. */
const MASS_LIKE_NOUNS = new Set([
  'money', 'news', 'work', 'music', 'time', 'homework', 'housework', 'bread',
  'rice', 'food', 'water', 'information', 'research', 'equipment', 'furniture',
  'advice', 'luggage', 'baggage', 'knowledge', 'traffic', 'weather', 'training',
  'software', 'hardware', 'vocabulary', 'feedback', 'evidence', 'progress',
  'health', 'happiness', 'patience', 'courage', 'electricity', 'energy',
  'pollution', 'rain', 'snow', 'wind', 'air', 'light', 'laughter', 'salt',
  'sugar', 'coffee', 'tea', 'milk',
]);

const ENOUGH_ADJECTIVE_SUFFIX = /^[a-z]+(?:ed|ent|ant|ous|ful|ive|able|ible|al|ic|ing)$/;
const ENOUGH_SHORT_ADJECTIVES = new Set([
  'good', 'bad', 'big', 'small', 'old', 'young', 'new', 'strong', 'weak',
  'fast', 'slow', 'hard', 'easy', 'long', 'short', 'high', 'low', 'hot',
  'cold', 'warm', 'cool', 'rich', 'poor', 'safe', 'clear', 'loud', 'quiet',
  'quick', 'serious', 'careful', 'polite', 'rude', 'kind', 'nice', 'smart',
  'bright', 'dark', 'light', 'heavy', 'busy', 'happy', 'healthy', 'ready',
  'sure', 'true', 'fair', 'deep', 'wide', 'close', 'tight', 'clean', 'sharp',
  'rough', 'smooth', 'sweet', 'difficult', 'important', 'necessary', 'obvious',
  'confident', 'experienced', 'skilled', 'trained', 'prepared', 'motivated',
  'educated', 'talented', 'qualified',
]);

const ADVERB_FROM_ADJECTIVE: Readonly<Record<string, string>> = Object.freeze({
  quick: 'quickly',
  slow: 'slowly',
  careful: 'carefully',
  quiet: 'quietly',
  loud: 'loudly',
  clear: 'clearly',
  serious: 'seriously',
  real: 'really',
  soft: 'softly',
  smooth: 'smoothly',
  patient: 'patiently',
  polite: 'politely',
  rude: 'rudely',
  safe: 'safely',
  dangerous: 'dangerously',
});

const AN_SOUND_EXCEPTIONS =
  /^(?:uni|use|usu|uti|ure|eu|ewe|one|once|ufo|uk|us|user|union|unit|univ|unique|uniform|unison|unanim|ubiq|uran|urinal|utility|utensil|euro|eulog|euphem)/i;
const SILENT_H =
  /^(?:hour|honest|honor|honour|heir|herb)/i;

function indefiniteArticle(word: string): 'a' | 'an' {
  const lower = word.toLowerCase();
  if (SILENT_H.test(lower)) return 'an';
  if (AN_SOUND_EXCEPTIONS.test(lower)) return 'a';
  return /^[aeiou]/.test(lower) ? 'an' : 'a';
}

function matchCase(sample: string, target: string): string {
  if (!sample) return target;
  if (sample === sample.toUpperCase() && /[A-Z]/.test(sample)) return target.toUpperCase();
  if (/^[A-Z]/.test(sample)) return target.charAt(0).toUpperCase() + target.slice(1);
  return target;
}

function isSentenceStart(text: string, index: number): boolean {
  let i = index - 1;
  while (i >= 0 && /\s/.test(text[i])) i--;
  return i < 0 || /[.!?]/.test(text[i]);
}

function pluralizeNoun(word: string): string {
  const lower = word.toLowerCase();
  if (IRREGULAR_SINGULAR_TO_PLURAL[lower]) return IRREGULAR_SINGULAR_TO_PLURAL[lower];
  if (/(?:s|x|z|ch|sh)$/.test(lower)) return `${lower}es`;
  if (/[^aeiou]y$/.test(lower)) return `${lower.slice(0, -1)}ies`;
  return `${lower}s`;
}

function singularizeNoun(word: string): string {
  const lower = word.toLowerCase();
  if (IRREGULAR_PLURAL_TO_SINGULAR[lower]) return IRREGULAR_PLURAL_TO_SINGULAR[lower];
  if (/ies$/.test(lower)) return `${lower.slice(0, -3)}y`;
  if (/(?:ses|xes|zes|ches|shes)$/.test(lower)) return lower.slice(0, -2);
  if (/s$/.test(lower)) return lower.slice(0, -1);
  return lower;
}

function isPluralNoun(word: string): boolean {
  const lower = word.toLowerCase();
  if (IRREGULAR_PLURALS.has(lower)) return true;
  return isCountPlural(lower);
}

function isSingularCountCandidate(word: string): boolean {
  const lower = word.toLowerCase();
  if (!/^[a-z]+$/.test(lower)) return false;
  if (lower.endsWith('s')) return false;
  if (isMassNoun(lower) || MASS_NOUN_PLURALS[lower]) return false;
  if (IRREGULAR_PLURALS.has(lower) || SINGULAR_LOOKING_PLURALS.has(lower)) return false;
  return true;
}

function baseVerbFromPast(word: string): string | null {
  const lower = word.toLowerCase();
  const irregular = baseFromIrregular(lower);
  if (irregular) return irregular;
  if (/ied$/.test(lower)) return `${lower.slice(0, -3)}y`;
  if (/ed$/.test(lower)) {
    const base = lower.slice(0, -2);
    if (/([b-df-hj-np-tv-z])\1$/.test(base)) {
      const collapsed = base.slice(0, -1);
      if (collapsed.length >= 3 && isKnownWord(collapsed)) return collapsed;
    }
    // Silent-e verbs ("realized" -> realize, "used" -> use) keep the e.
    const withE = `${base}e`;
    if (isKnownWord(withE)) return withE;
    if (isKnownWord(base)) return base;
    return base;
  }
  return null;
}

function baseVerbFromThirdPerson(word: string): string | null {
  const lower = word.toLowerCase();
  const fromPresent = baseFromPresent(lower);
  if (fromPresent) return fromPresent;
  if (/ies$/.test(lower)) return `${lower.slice(0, -3)}y`;
  if (/es$/.test(lower)) {
    const candidate = lower.slice(0, -2);
    if (candidate.length >= 2) return candidate;
  }
  if (/s$/.test(lower) && !/(ss|us|is|as)$/.test(lower)) {
    return lower.slice(0, -1);
  }
  return null;
}

/**
 * Resolve the do-support auxiliary and base form for a finite lexical verb
 * after a fronted negative or restrictive adverb. Returns null for auxiliaries
 * (which invert directly) and for words that are not recognisable verbs.
 */
function doSupportFor(
  pronoun: string,
  verb: string
): { auxiliary: string; base: string } | null {
  const lower = verb.toLowerCase();
  if (
    [
      'is', 'are', 'was', 'were', 'has', 'have', 'had', 'can', 'could', 'will',
      'would', 'should', 'may', 'might', 'must', 'do', 'does', 'did',
    ].includes(lower)
  ) {
    return null;
  }
  const past = baseVerbFromPast(lower);
  if (past && /(?:ed|ew|ought|elt|ade|ook|ave|ote|ent|egan|aw)$/.test(lower)) {
    return { auxiliary: 'did', base: past };
  }
  if (['he', 'she', 'it'].includes(pronoun.toLowerCase())) {
    const base = baseVerbFromThirdPerson(lower);
    return base ? { auxiliary: 'does', base } : null;
  }
  const fromPresent = baseFromPresent(lower);
  const base = fromPresent ?? (BASE_VERBS.has(lower) ? lower : null);
  return base ? { auxiliary: 'do', base } : null;
}

function makeCandidate(
  ruleId: string,
  start: number,
  end: number,
  original: string,
  replacement: string,
  confidence: number,
  category: string,
  rationale: string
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
    provenance: 'IdiomOptima coverage-gap rule family (src/engine/coverageGaps.ts)',
  };
}

function emit(
  out: CorrectionCandidate[],
  text: string,
  ruleId: string,
  start: number,
  end: number,
  replacement: string,
  confidence: number,
  category: string,
  rationale: string
): void {
  if (start < 0 || end <= start || end > text.length) return;
  const original = text.slice(start, end);
  if (!replacement || replacement === original) return;
  out.push(
    makeCandidate(ruleId, start, end, original, replacement, confidence, category, rationale)
  );
}

function addWordFormCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  const simple: Array<{
    id: string;
    pattern: RegExp;
    replace: (match: RegExpExecArray) => string | null;
    category: string;
    rationale: string;
    confidence?: number;
  }> = [
    {
      id: 'PRON-REFLEXIVE-THEIRSELVES-001',
      pattern: /\btheirselves\b/gi,
      replace: (m) => matchCase(m[0], 'themselves'),
      category: 'PRON',
      rationale: 'The plural reflexive pronoun is "themselves".',
    },
    {
      id: 'PRON-REFLEXIVE-HIMSELF-001',
      pattern: /\bhisself\b/gi,
      replace: (m) => matchCase(m[0], 'himself'),
      category: 'PRON',
      rationale: 'The standard reflexive pronoun is "himself".',
    },
    {
      id: 'PREP-AWARE-OF-001',
      pattern: /\b(aware|unaware)\s+about\b/gi,
      replace: (m) => `${m[1]} of`,
      category: 'PREP',
      rationale: 'The adjective "aware" takes the preposition "of".',
    },
    {
      id: 'PREP-DIFFERENT-FROM-001',
      pattern: /\bdifferent\s+of\b/gi,
      replace: (m) => matchCase(m[0], 'different from'),
      category: 'PREP',
      rationale: 'Comparison with "different" takes "from", not "of".',
    },
    {
      id: 'BC-MASS-RESEARCH-001',
      pattern: /\bfurther\s+researches\b/gi,
      replace: (m) => {
        const preceding = m.input.slice(Math.max(0, m.index - 24), m.index);
        // In "She further researches the topic", "researches" is a finite verb
        // modified by the adverb "further", not a plural mass noun.
        if (
          /\b(?:i|you|he|she|it|we|they|who|that|which|to|will|would|can|could|should|must|may|might|do|does|did|not)\s+$/i.test(
            preceding
          )
        ) {
          return null;
        }
        return matchCase(m[0], 'further research');
      },
      category: 'NUM',
      rationale: '"Research" is an uncountable noun and takes no plural -es.',
      confidence: 0.99,
    },
    {
      id: 'SYN-PASSIVE-INTRANSITIVE-001',
      pattern: /\b(was|were|is|are|been|being)\s+(happened|occurred|arisen|appeared|existed|belonged)\b/gi,
      replace: (m) => matchCase(m[1], m[2]),
      category: 'SYN',
      rationale: '"Happen/occur/arise" are intransitive and cannot form a passive with "be".',
    },
    {
      id: 'SYN-IT-IS-NEED-001',
      pattern: /\b(it)\s+is\s+(need|require)\s+to\s+be\b/gi,
      replace: (m) =>
        `${matchCase(m[1], 'it')} ${thirdPersonSingular(m[2].toLowerCase())} to be`,
      category: 'SYN',
      rationale: '"It needs/requires to be" takes a finite lexical verb, not "is need".',
    },
    {
      id: 'DET-SO-SUCH-001',
      pattern: /\bso\s+(a|an)\s+([a-z]+)\s+([a-z]+)\b/gi,
      replace: (m) => {
        const word = m[2].toLowerCase();
        // Only rewrite "so a/an + adjective + noun". Without an adjective,
        // "so a child can learn" is a legitimate "so" + clause.
        const looksLikeAdjective =
          /(?:ful|ous|ive|able|ible|al|ic|ent|ant|ed|ing|ary|ory|ish|less|like|some|y)$/.test(word) ||
          [
            'good', 'bad', 'big', 'small', 'large', 'little', 'long', 'short',
            'new', 'old', 'young', 'high', 'low', 'fast', 'slow', 'easy', 'hard',
            'simple', 'complex', 'clear', 'serious', 'great', 'poor', 'rich',
            'strong', 'weak', 'safe', 'useful', 'important', 'difficult', 'nice',
            'fine', 'rare', 'common', 'modern', 'recent', 'early', 'late',
          ].includes(word);
        if (!looksLikeAdjective) return null;
        return `${matchCase(m[0].split(/\s/)[0], 'such')} ${m[1]} ${m[2]} ${m[3]}`;
      },
      category: 'AGR',
      rationale: 'The intensifier before "a/an + adjective + noun" is "such", not "so".',
    },
    {
      id: 'SYN-RESUMPTIVE-SUBJECT-001',
      pattern:
        /\b(my|his|her|our|their|your)\s+([a-z]+)\s+(he|she|it|they)\s+(is|are|was|were|has|have|had|does|do|did|will|would|can|could)\b/gi,
      replace: (m) => `${matchCase(m[1], m[1].toLowerCase())} ${m[2]} ${m[4]}`,
      category: 'SYN',
      rationale: 'A resumptive subject pronoun after a full noun subject is redundant.',
    },
    {
      id: 'BC-CONTRACTION-THEYRE-001',
      pattern: /\b(their|there)\s+going\s+to\b/gi,
      replace: (m) => `${matchCase(m[1], "they're")} going to`,
      category: 'SPELL',
      rationale: '"Going to" after a subject requires "they\'re" (they are), not "their/there".',
    },
    {
      id: 'ART-DECADE-001',
      pattern: /\bin\s+((?:1[0-9]|20)\d0)s\b/gi,
      replace: (m) => `${matchCase(m[0].split(/\s/)[0], 'in')} the ${m[1]}s`,
      category: 'ART',
      rationale: 'A decade named by a year range takes the definite article: "in the 1990s".',
    },
    {
      id: 'PREP-TIME-ON-DAY-001',
      pattern:
        /\b(in)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b(?=\s*(?:[.,;:!?]|$|\b(?:morning|afternoon|evening|night)\b))/gi,
      replace: (m) => {
        const day = m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase();
        return `${matchCase(m[1], 'on')} ${day}`;
      },
      category: 'PREP',
      rationale: 'Days of the week take the preposition "on".',
    },
    {
      id: 'BC-MISSING-APOSTROPHE-001',
      pattern:
        /\b(isnt|arent|wasnt|werent|dont|doesnt|didnt|cant|couldnt|shouldnt|wouldnt|mustnt|neednt|mightnt|havent|hasnt|hadnt|wont)\b/gi,
      replace: (m) => {
        const word = m[1].toLowerCase();
        const after = m.input.slice(m.index + m[0].length);
        // Keep the lexical words "wont to" (accustomed) and "the cant" (jargon).
        if (word === 'wont' && /^\s+to\b/i.test(after)) return null;
        if (word === 'cant') {
          const before = m.input.slice(Math.max(0, m.index - 12), m.index);
          if (/\b(?:the|a|an|his|her|their|its)\s+$/i.test(before)) return null;
        }
        const map: Record<string, string> = {
          isnt: "isn't",
          arent: "aren't",
          wasnt: "wasn't",
          werent: "weren't",
          dont: "don't",
          doesnt: "doesn't",
          didnt: "didn't",
          cant: "can't",
          couldnt: "couldn't",
          shouldnt: "shouldn't",
          wouldnt: "wouldn't",
          mustnt: "mustn't",
          neednt: "needn't",
          mightnt: "mightn't",
          havent: "haven't",
          hasnt: "hasn't",
          hadnt: "hadn't",
          wont: "won't",
        };
        return map[m[1].toLowerCase()] ?? null;
      },
      category: 'SPELL',
      rationale: 'A negative contraction keeps the apostrophe: "isn\'t", "don\'t".',
    },
    {
      id: 'BC-THEIR-EXISTENTIAL-001',
      pattern: /\btheir\s+(is|are|was|were|has|have|had)\b/gi,
      replace: (m) => `${matchCase(m[0].split(/\s/)[0], 'there')} ${m[1]}`,
      category: 'SPELL',
      rationale: 'Existential "there is/are" is not the possessive "their".',
    },
    {
      id: 'PREP-BY-FOOT-001',
      pattern: /\bby\s+foot\b/gi,
      replace: (m) => matchCase(m[0], 'on foot'),
      category: 'PREP',
      rationale: 'The fixed phrase for walking is "on foot".',
    },
    {
      id: 'PREP-FAMOUS-FOR-001',
      pattern: /\b(famous|renowned|noted)\s+(of|about)\b/gi,
      replace: (m) => `${m[1]} for`,
      category: 'PREP',
      rationale: '"Famous/renowned/noted" selects the preposition "for".',
    },
    {
      id: 'PREP-FULL-OF-001',
      pattern: /\bfull\s+with\b/gi,
      replace: (m) => matchCase(m[0], 'full of'),
      category: 'PREP',
      rationale: '"Full" selects the preposition "of".',
    },
    {
      id: 'PREP-ACCUSTOMED-TO-001',
      pattern: /\baccustomed\s+(with|in)\b/gi,
      replace: (m) => matchCase(m[0].split(/\s/)[0], 'accustomed to'),
      category: 'PREP',
      rationale: '"Accustomed" selects the preposition "to".',
    },
    {
      id: 'PREP-ADDICTED-TO-001',
      pattern: /\baddicted\s+(with|of|on)\b/gi,
      replace: (m) => matchCase(m[0].split(/\s/)[0], 'addicted to'),
      category: 'PREP',
      rationale: '"Addicted" selects the preposition "to".',
    },
    {
      id: 'PREP-EMOTION-OF-001',
      pattern: /\b(scared|terrified|frightened)\s+from\b/gi,
      replace: (m) => `${m[1]} of`,
      category: 'PREP',
      rationale: 'Fear adjectives select the preposition "of".',
    },
    {
      id: 'PREP-NOUN-COLLOCATION-001',
      pattern: /\b(reason)\s+of\s+(the|a|an|this|that|my|your|his|her|its|our|their)\b/gi,
      replace: (m) => {
        // "a reason of the highest order" is idiomatic; keep that frame.
        const after = m.input.slice(m.index + m[0].length);
        if (/^\s+(?:highest|lowest|utmost|greatest|first|last|foremost|order)\b/i.test(after)) {
          return null;
        }
        return `${m[1]} for ${m[2]}`;
      },
      category: 'PREP',
      rationale: '"Reason" selects "for": "the reason for the failure".',
    },
    {
      id: 'PREP-NOUN-COLLOCATION-001',
      pattern: /\b(answer)\s+of\s+(the|a|an|this|that|my|your|his|her|its|our|their)\b/gi,
      replace: (m) => `${m[1]} to ${m[2]}`,
      category: 'PREP',
      rationale: '"Answer" selects "to": "the answer to the question".',
    },
    {
      id: 'PREP-NOUN-COLLOCATION-001',
      pattern: /\b(access)\s+of\s+(the|a|an|this|that|my|your|his|her|its|our|their)\b/gi,
      replace: (m) => `${m[1]} to ${m[2]}`,
      category: 'PREP',
      rationale: '"Access" selects "to": "access to the building".',
    },
    {
      id: 'PREP-NOUN-COLLOCATION-001',
      pattern: /\b(effect)\s+to\s+(the|a|an|this|that|my|your|his|her|its|our|their)\b/gi,
      replace: (m) => {
        // "give effect to the law" is a fixed legal frame.
        const preceding = m.input.slice(Math.max(0, m.index - 20), m.index);
        if (/\b(?:give|gives|gave|given|giving)\s+$/i.test(preceding)) return null;
        return `${m[1]} on ${m[2]}`;
      },
      category: 'PREP',
      rationale: '"Effect" selects "on": "the effect on the body".',
    },
    {
      id: 'PREP-NOUN-COLLOCATION-001',
      pattern:
        /\b(impact)\s+in\s+((?:the\s+)?(?:economy|society|world|environment|health|education|industry|market|region|community|area|field|sector|business|politics|culture|sports?|science|technology|life|lives|children|students|workers|patients|families))\b/gi,
      replace: (m) => `${m[1]} on ${m[2]}`,
      category: 'PREP',
      rationale: '"Impact" selects "on" before a field or group: "the impact on the economy".',
    },
    {
      id: 'PREP-NOUN-COLLOCATION-001',
      pattern:
        /\b(key)\s+of\s+(success|failure|the\s+(?:problem|mystery|question|puzzle|situation|case|project|plan|future))\b/gi,
      replace: (m) => `${m[1]} to ${m[2]}`,
      category: 'PREP',
      rationale: '"Key" selects "to": "the key to success".',
    },
    {
      id: 'PREP-TALENT-FOR-001',
      pattern: /\b(talent|passion|aptitude|flair)\s+of\s+([a-z]+ing)\b/gi,
      replace: (m) => `${m[1]} for ${m[2]}`,
      category: 'PREP',
      rationale: '"Talent/passion/aptitude/flair" selects "for" before an activity.',
    },
    {
      id: 'PREP-FOCUS-ON-001',
      pattern:
        /\b(focus|focuses|focused|focusing)\s+in\s+(grammar|writing|reading|speaking|listening|vocabulary|pronunciation|research|science|mathematics|math|history|literature|education|business|economics|politics|technology|engineering|medicine|law)\b/gi,
      replace: (m) => `${m[1]} on ${m[2]}`,
      category: 'PREP',
      rationale: '"Focus" selects "on" before a subject or topic.',
    },
    {
      id: 'PREP-WORRIED-ABOUT-001',
      pattern:
        /\bworried\s+for\s+((?:the\s+)?(?:exam|test|interview|meeting|results?|grades?|outcome|presentation))\b/gi,
      replace: (m) => `worried about ${m[1]}`,
      category: 'PREP',
      rationale: '"Worried" selects "about" before an event or result.',
    },
    {
      id: 'VAL-TELL-TO-001',
      pattern: /\b(told|tells|tell)\s+to\s+(me|him|her|us|them|you)\b/gi,
      replace: (m) => {
        const preceding = m.input.slice(Math.max(0, m.index - 20), m.index);
        // "The story was told to me" is a grammatical passive; only the active
        // "He told to me" frame drops the preposition.
        if (/\b(?:was|were|is|are|been|being|be|get|got|gets|getting)\s+$/i.test(preceding)) {
          return null;
        }
        return `${m[1]} ${m[2]}`;
      },
      category: 'SYN',
      rationale: '"Tell" takes a direct indirect object: "told me", not "told to me".',
    },
    {
      id: 'ART-MUSICAL-INSTRUMENT-001',
      pattern:
        /\b(play|plays|played|playing)\s+(piano|guitar|violin|drums|flute|cello|trumpet|clarinet|saxophone|organ|harp|banjo|ukulele|trombone|oboe|bassoon|recorder|xylophone)\b(?=\s*(?:[.,;:!?]|$|\b(?:for|at|in|on|with|every|after|before|when|while|and|but)\b))/gi,
      replace: (m) => `${m[1]} the ${m[2]}`,
      category: 'ART',
      rationale: 'A musical instrument takes the definite article: "plays the piano".',
    },
    {
      id: 'PREP-TO-HOME-001',
      pattern: /\b(go|goes|went|gone|going|come|came|coming|return|returns|returned|get|gets|got|getting)\s+to\s+home\b/gi,
      replace: (m) => `${m[1]} home`,
      category: 'PREP',
      rationale: '"Home" is an adverbial of place and takes no "to": "go home".',
    },
    {
      id: 'ART-ACRONYM-001',
      pattern: /\b(a|an)\s+([A-Z]{2,}[A-Za-z0-9&-]*)\b/g,
      replace: (m) => {
        const acronym = m[2];
        const upper = acronym.toUpperCase();
        const wordAcronyms: Record<string, 'a' | 'an'> = {
          NASA: 'a',
          NATO: 'a',
          NAFTA: 'a',
          UNESCO: 'a',
          UNICEF: 'a',
          UNIDO: 'a',
          UNU: 'a',
        };
        const article = wordAcronyms[upper] ?? (/[AEFHILMNORSX]/.test(upper.charAt(0)) ? 'an' : 'a');
        if (article === m[1].toLowerCase()) return null;
        return `${matchCase(m[1], article)} ${acronym}`;
      },
      category: 'ART',
      rationale: 'The indefinite article before an initialism follows its spoken first sound: "an NBA team".',
    },
    {
      id: 'NUM-FE-PLURAL-001',
      pattern:
        /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|many|\d+)\s+(loafs|leafs|knifes|wifes|wolfs|shelfs|thiefs|halfs|calfs|elfs|sheafs)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          loafs: 'loaves',
          leafs: 'leaves',
          knifes: 'knives',
          wifes: 'wives',
          wolfs: 'wolves',
          shelfs: 'shelves',
          thiefs: 'thieves',
          halfs: 'halves',
          calfs: 'calves',
          elfs: 'elves',
          sheafs: 'sheaves',
        };
        const plural = map[m[2].toLowerCase()];
        return plural ? `${m[1]} ${plural}` : null;
      },
      category: 'NUM',
      rationale: 'Nouns ending in -f/-fe form the plural with -ves: "loaves", "knives".',
    },
    {
      id: 'NUM-COMPOUND-PLURAL-001',
      pattern: /\b(sister|brother|mother|father|daughter|son|parent)-in-laws\b/gi,
      replace: (m) => `${pluralizeNoun(m[1])}-in-law`,
      category: 'NUM',
      rationale: 'A compound plural pluralises the head noun: "sisters-in-law".',
    },
    {
      id: 'DET-WHOLE-THE-001',
      pattern: /\bthe\s+whole\s+the\b/gi,
      replace: (m) => `${matchCase(m[0].split(/\s/)[0], 'the')} whole`,
      category: 'AGR',
      rationale: 'The determiner frame is "the whole + noun", with no second "the".',
    },
    {
      id: 'DET-QUANT-COUNTABILITY-001',
      pattern: /\b(too\s+)?(much|many)\s+([a-z]+)\b/gi,
      replace: (m) => {
        const quantifier = m[2].toLowerCase();
        const noun = m[3].toLowerCase();
        const isMass =
          isMassNoun(noun) || Boolean(MASS_NOUN_PLURALS[noun]) || MASS_LIKE_NOUNS.has(noun);
        const isPlural = isPluralNoun(noun);
        if (quantifier === 'much' && isPlural && !isMass) {
          return `${m[1] ?? ''}many ${m[3]}`;
        }
        if (quantifier === 'many' && isMass) {
          return `${m[1] ?? ''}much ${m[3]}`;
        }
        return null;
      },
      category: 'AGR',
      rationale: 'Count plurals take "many"; uncountable nouns take "much".',
    },
    {
      id: 'AGR-MEASURE-AMOUNT-001',
      pattern:
        /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)\s+(years|months|weeks|days|hours|minutes|seconds|decades|centuries|miles|kilometers|kilometres|kilograms|pounds|dollars|euros|meters|metres|liters|litres)\s+(are|were)\s+(a|an)\s+/gi,
      replace: (m) => `${m[1]} ${m[2]} ${m[3].toLowerCase() === 'are' ? 'is' : 'was'} ${m[4]} `,
      category: 'AGR',
      rationale: 'A measured amount is treated as a single quantity: "Ten years is a long time".',
    },
    {
      id: 'AGR-ICS-SUBJECT-SINGULAR-001',
      pattern:
        /\b(Mathematics|Physics|Economics|Politics|Statistics|Linguistics|Ethics|Athletics|Gymnastics)\s+(are|were)\s+(?=(?:my|our|his|her|their|the|a|an)\s+(?:favourite|favorite|best|worst|main|major|hardest|easiest|most|least|difficult|easy|interesting|important|subject|course|class|topic|field|discipline|requirement)\b)/g,
      replace: (m) => `${m[1]} ${m[2].toLowerCase() === 'are' ? 'is' : 'was'} `,
      category: 'AGR',
      rationale: 'A discipline name ending in -ics is singular: "Mathematics is my favourite subject".',
    },
    {
      id: 'AGR-NEWS-SINGULAR-001',
      pattern: /\b(news)\s+(are|were|have|seem|appear|sound|look)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          are: 'is',
          were: 'was',
          have: 'has',
          seem: 'seems',
          appear: 'appears',
          sound: 'sounds',
          look: 'looks',
        };
        return `${m[1]} ${map[m[2].toLowerCase()] ?? m[2]}`;
      },
      category: 'AGR',
      rationale: '"News" is grammatically singular: "The news is surprising".',
    },
    {
      id: 'AGR-THERE-MUCH-SINGULAR-001',
      pattern: /\bthere\s+(are|were)\s+(too\s+)?much\s+([a-z]+)\b/gi,
      replace: (m) => {
        const noun = m[3].toLowerCase();
        const isMass =
          isMassNoun(noun) || Boolean(MASS_NOUN_PLURALS[noun]) || MASS_LIKE_NOUNS.has(noun);
        if (!isMass) return null;
        const there = matchCase(m[0].slice(0, 5), 'there');
        const be = m[1].toLowerCase() === 'are' ? 'is' : 'was';
        return `${there} ${be} ${m[2] ?? ''}much ${m[3]}`;
      },
      category: 'AGR',
      rationale: 'Expletive "there" takes singular agreement with a "much + mass noun" complement.',
    },
    {
      id: 'DET-COMPARATIVE-OF-TWO-001',
      pattern: /\bthe\s+([a-z]+est)\s+of\s+the\s+two\b/gi,
      replace: (m) => {
        const word = m[1].toLowerCase();
        // Explicit pairs avoid misreading adjectives that merely end in -est
        // ("honest", "modest") as superlatives.
        const comparatives: Record<string, string> = {
          best: 'better', worst: 'worse', least: 'less', eldest: 'elder',
          tallest: 'taller', shortest: 'shorter', oldest: 'older', youngest: 'younger',
          newest: 'newer', largest: 'larger', smallest: 'smaller', biggest: 'bigger',
          longest: 'longer', fastest: 'faster', slowest: 'slower', strongest: 'stronger',
          weakest: 'weaker', highest: 'higher', lowest: 'lower', deepest: 'deeper',
          widest: 'wider', narrowest: 'narrower', closest: 'closer', farthest: 'farther',
          furthest: 'further', earliest: 'earlier', latest: 'later', hardest: 'harder',
          easiest: 'easier', simplest: 'simpler', nicest: 'nicer', kindest: 'kinder',
          smartest: 'smarter', brightest: 'brighter', darkest: 'darker', lightest: 'lighter',
          heaviest: 'heavier', cleanest: 'cleaner', clearest: 'clearer', sharpest: 'sharper',
          smoothest: 'smoother', softest: 'softer', sweetest: 'sweeter', coolest: 'cooler',
          warmest: 'warmer', hottest: 'hotter', coldest: 'colder', richest: 'richer',
          poorest: 'poorer', safest: 'safer', busiest: 'busier', happiest: 'happier',
          healthiest: 'healthier', luckiest: 'luckier', prettiest: 'prettier',
          ugliest: 'uglier', friendliest: 'friendlier', funniest: 'funnier',
          greatest: 'greater', finest: 'finer', boldest: 'bolder', bravest: 'braver',
          calmest: 'calmer', cheapest: 'cheaper', loudest: 'louder', quietest: 'quieter',
          quickest: 'quicker', freshest: 'fresher', fullest: 'fuller',
          hungriest: 'hungrier', neatest: 'neater', saddest: 'sadder',
          strangest: 'stranger', wettest: 'wetter', driest: 'drier',
        };
        const comparative = comparatives[word];
        if (!comparative) return null;
        return `${matchCase(m[0].split(/\s/)[0], 'the')} ${comparative} of the two`;
      },
      category: 'AGR',
      rationale: 'A comparison of two items takes the comparative, not the superlative: "the taller of the two".',
    },
  ];

  for (const spec of simple) {
    const regex = new RegExp(spec.pattern.source, spec.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const replacement = spec.replace(match);
      if (replacement === null) continue;
      emit(
        out,
        text,
        spec.id,
        match.index,
        match.index + match[0].length,
        replacement,
        spec.confidence ?? 0.98,
        spec.category,
        spec.rationale
      );
    }
  }
}

function addPronounCaseCandidates(text: string, out: CorrectionCandidate[]): void {
  const regex = new RegExp(
    `\\b(him|her|me|them|us)\\s+and\\s+(I|he|she|we|they)\\b` +
      `(?=\\s+(?:[a-z]+ed|${Array.from(FINITE_VERB_FORMS).join('|')})\\b)`,
    'gi'
  );
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const subject = OBJECT_TO_SUBJECT_PRONOUN[match[1].toLowerCase()];
    if (!subject) continue;
    const replacement = `${matchCase(match[1], subject)} and ${match[2]}`;
    emit(
      out,
      text,
      'AGR-PRON-SUBJECT-COORD-003',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      `A coordinated subject takes the subject pronoun "${subject}", not "${match[1]}".`
    );
  }
}

function addMeasureAndQuantifierCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  // "Three year ago" -> "Three years ago".
  const measureAgo =
    /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|many|a\s+few)\s+(year|month|week|day|hour|minute|second|decade|century)\s+ago\b/gi;
  let match: RegExpExecArray | null;
  while ((match = measureAgo.exec(text)) !== null) {
    const plural = pluralizeNoun(match[2]);
    const replacement = `${match[1]} ${plural} ago`;
    emit(
      out,
      text,
      'NUM-MEASURE-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'NUM',
      `A measure noun after a cardinal greater than one is plural: "${plural} ago".`
    );
  }

  // "since three years" -> "for three years". A duration takes "for"; "since"
  // takes a point in time.
  const sinceDuration =
    /\b(since)\s+(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|many|a\s+few)\s+(years?|months?|weeks?|days?|hours?|minutes?|decades?|centuries)\b(?!\s+ago\b)/gi;
  while ((match = sinceDuration.exec(text)) !== null) {
    const replacement = `${matchCase(match[1], 'for')} ${match[2]} ${match[3]}`;
    emit(
      out,
      text,
      'PREP-SINCE-DURATION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'PREP',
      'A duration takes "for"; "since" is used with a starting point in time.'
    );
  }

  // "five student joined" -> "five students joined".
  const cardinalNounVerb =
    /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|\d+)\s+([a-z]+)\s+([a-z]+ed|went|came|began|saw|took|gave|made|found|knew|thought|told|left|felt|became|showed|had|was|were|is|are)\b/gi;
  while ((match = cardinalNounVerb.exec(text)) !== null) {
    if (/^\d+$/.test(match[1]) && Number(match[1]) < 2) continue;
    const noun = match[2];
    if (!isSingularCountCandidate(noun)) continue;
    if (!/^[a-z]/.test(noun)) continue;
    const replacement = `${match[1]} ${matchCase(noun, pluralizeNoun(noun))} ${match[3]}`;
    emit(
      out,
      text,
      'NUM-CARDINAL-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'NUM',
      `The count noun "${noun}" after the cardinal "${match[1]}" must be plural.`
    );
  }

  // "these book are" -> "these books are".
  const demPlural =
    /\b(these|those)\s+([a-z]+)\s+(are|were|is|was|have|has|make|makes|seem|seems|look|looks|suggest|suggests|appear|appears|belong|belongs|contain|contains|provide|provides|show|shows)\b/gi;
  while ((match = demPlural.exec(text)) !== null) {
    const noun = match[2];
    if (!isSingularCountCandidate(noun)) continue;
    const plural = matchCase(noun, pluralizeNoun(noun));
    const replacement = `${match[1]} ${plural} ${match[3]}`;
    emit(
      out,
      text,
      'DET-DEM-PLURAL-NOUN-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      `The demonstrative "${match[1]}" requires a plural noun: "${plural}".`
    );
  }

  // "One of the reason is" -> "One of the reasons is".
  const oneOfThe =
    /\b(one|each|every|none|either|neither)\s+of\s+the\s+([a-z]+)\s+(is|are|was|were|has|have|had|seems|seemed|looks|looked|becomes|became|remains|remained|contains|includes)\b/gi;
  while ((match = oneOfThe.exec(text)) !== null) {
    const noun = match[2];
    if (!isSingularCountCandidate(noun)) continue;
    const plural = matchCase(noun, pluralizeNoun(noun));
    const replacement = `${match[1]} of the ${plural} ${match[3]}`;
    emit(
      out,
      text,
      'NUM-ONE-OF-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'NUM',
      `"One of the" selects a plural noun: "one of the ${plural}".`
    );
  }

  // "One of my friend lives" -> "One of my friends lives".
  const oneOfPossessive =
    /\b(one|each|every|none|either|neither)\s+of\s+(my|your|his|her|its|our|their)\s+([a-z]+)\s+(is|are|was|were|has|have|had|seems|seemed|looks|looked|becomes|became|remains|remained|contains|includes|lives|lived|works|worked|comes|came|goes|went)\b/gi;
  while ((match = oneOfPossessive.exec(text)) !== null) {
    const noun = match[3];
    if (!isSingularCountCandidate(noun)) continue;
    const plural = matchCase(noun, pluralizeNoun(noun));
    const replacement = `${match[1]} of ${match[2]} ${plural} ${match[4]}`;
    emit(
      out,
      text,
      'NUM-ONE-OF-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'NUM',
      `A partitive with a possessive selects a plural noun: "one of ${match[2]} ${plural}".`
    );
  }

  // "each students received" -> "each student received".
  const eachPlural =
    /\beach\s+([a-z]+s)\s+(received|has|have|had|is|are|was|were|does|do|did|gets|got|makes|made|takes|took|needs|needed|wants|wanted|shows|showed|suggests|suggested|gives|gave|requires|required|works|worked|studies|studied|comes|came|goes|went|sees|saw|knows|knew|thinks|thought|says|said|uses|used|finds|found|keeps|kept|leaves|left|feels|felt|becomes|became|remains|remained|appears|appeared|looks|looked)\b/gi;
  while ((match = eachPlural.exec(text)) !== null) {
    const noun = match[1];
    if (!isCountPlural(noun) || SINGULAR_LOOKING_PLURALS.has(noun.toLowerCase())) continue;
    const singular = matchCase(noun, singularizeNoun(noun));
    const eachWord = matchCase(match[0].split(/\s/)[0], 'each');
    const replacement = `${eachWord} ${singular} ${match[2]}`;
    emit(
      out,
      text,
      'DET-EACH-SINGULAR-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      `Distributive "each" takes a singular noun: "${eachWord} ${singular}".`
    );
  }

  // "every students must" -> "every student must"; "every days he" -> "every day he".
  const everyPlural =
    /\bevery\s+([a-z]+s)\s+(received|has|have|had|is|are|was|were|does|do|did|gets|got|makes|made|takes|took|needs|needed|wants|wanted|shows|showed|suggests|suggested|gives|gave|requires|required|works|worked|studies|studied|comes|came|goes|went|sees|saw|knows|knew|thinks|thought|says|said|uses|used|finds|found|keeps|kept|leaves|left|feels|felt|becomes|became|remains|remained|appears|appeared|looks|looked|must|can|could|will|would|should|may|might|he|she|it|they|we|you|I)\b/gi;
  while ((match = everyPlural.exec(text)) !== null) {
    const noun = match[1];
    if (!isCountPlural(noun) || SINGULAR_LOOKING_PLURALS.has(noun.toLowerCase())) continue;
    const singular = matchCase(noun, singularizeNoun(noun));
    const everyWord = matchCase(match[0].split(/\s/)[0], 'every');
    const replacement = `${everyWord} ${singular} ${match[2]}`;
    emit(
      out,
      text,
      'DET-EVERY-SINGULAR-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      `Distributive "every" takes a singular noun: "${everyWord} ${singular}".`
    );
  }

  // "another people arrived" -> "other people arrived".
  const anotherPlural = /\banother\s+([a-z]+)\b/gi;
  while ((match = anotherPlural.exec(text)) !== null) {
    const noun = match[1];
    const lowerNoun = noun.toLowerCase();
    if (!isPluralNoun(noun) || SINGULAR_LOOKING_PLURALS.has(lowerNoun)) continue;
    const other = matchCase(match[0].split(/\s/)[0], 'other');
    const replacement = `${other} ${noun}`;
    emit(
      out,
      text,
      'DET-ANOTHER-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      '"Another" modifies a singular noun; a plural noun takes "other".'
    );
  }

  // "both of the student are" -> "both of the students are";
  // "all of the student have" -> "all of the students have".
  const bothAllOf =
    /\b(both|all)\s+of\s+(the|my|your|his|her|its|our|their)\s+([a-z]+)\s+(are|were|have|had|seem|seemed|appear|appeared|look|looked|become|became|remain|remained)\b/gi;
  while ((match = bothAllOf.exec(text)) !== null) {
    const noun = match[3];
    if (!isSingularCountCandidate(noun)) continue;
    // A collective noun can take plural agreement in British English
    // ("all of the class have left"); do not turn it into a count plural.
    if (
      [
        'class', 'team', 'staff', 'group', 'family', 'committee', 'audience',
        'public', 'police', 'government', 'company', 'board', 'jury', 'crew',
        'faculty', 'personnel', 'cattle', 'union', 'management',
      ].includes(noun.toLowerCase())
    ) {
      continue;
    }
    const plural = matchCase(noun, pluralizeNoun(noun));
    const replacement = `${match[1]} of ${match[2]} ${plural} ${match[4]}`;
    emit(
      out,
      text,
      'DET-BOTH-ALL-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      `A plural partitive selects a plural noun: "${match[1]} of ${match[2]} ${plural}".`
    );
  }

  // "the others people left" -> "the other people left".
  const theOthers = /\bthe\s+others\s+([a-z]+)\b/gi;
  while ((match = theOthers.exec(text)) !== null) {
    if (!isPluralNoun(match[1])) continue;
    const replacement = `${matchCase(match[0].split(/\s/)[0], 'the')} other ${match[1]}`;
    emit(
      out,
      text,
      'DET-OTHERS-ADJ-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      'Before a noun, "other" is an adjective; "others" stands alone.'
    );
  }

  // "most of people" -> "most people".
  const mostOf =
    /\bmost\s+of\s+(?!the\b|these\b|those\b|this\b|that\b|my\b|your\b|his\b|her\b|its\b|our\b|their\b|a\b|an\b)([a-z]+)\b/gi;
  while ((match = mostOf.exec(text)) !== null) {
    if (!isPluralNoun(match[1])) continue;
    const replacement = `${matchCase(match[0].split(/\s/)[0], 'most')} ${match[1]}`;
    emit(
      out,
      text,
      'DET-MOST-OF-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      'A bare plural after "most" takes no "of": "most people".'
    );
  }
}

function addTenseAndAgreementCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  // "am living here since 2015" -> "have been living here since 2015".
  const progressiveSince =
    /\b(i|you|we|they|he|she|it)\s+(?:am|is|are)\s+([a-z]+ing)\b(?=[^.;!?,]{0,80}?\bsince\s+(?=(?:\d{4}|January|February|March|April|May|June|July|August|September|October|November|December|morning|noon|afternoon|evening|night|childhood|last\s+\w+|yesterday|then)\b))/gi;
  let match: RegExpExecArray | null;
  while ((match = progressiveSince.exec(text)) !== null) {
    const pronoun = match[1];
    const lower = pronoun.toLowerCase();
    const auxiliary = ['he', 'she', 'it'].includes(lower) ? 'has' : 'have';
    const pronounText = lower === 'i' ? 'I' : matchCase(pronoun, lower);
    // Replace only the pronoun + auxiliary + participle so the surrounding
    // sentence (and any space before "since") stays byte-for-byte intact.
    const replacement = `${pronounText} ${auxiliary} been ${match[2]}`;
    emit(
      out,
      text,
      'TNS-PRESENT-PERFECT-PROGRESSIVE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'TNS',
      `An action continuing from a past starting point takes the present perfect progressive ("${pronounText} ${auxiliary} been ${match[2]}").`
    );
  }

  // "has been working here since she is young" -> "since she was young".
  const perfectSincePresent =
    /\b(has|have)\s+been\s+[a-z]+ing\b[^.!?;]*?\bsince\s+(I|you|he|she|it|we|they)\s+(am|is|are)\s+(young|a child|a kid|a teenager|a baby|small|little|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/gi;
  while ((match = perfectSincePresent.exec(text)) !== null) {
    const pronoun = match[2];
    const lower = pronoun.toLowerCase();
    const pronounText = lower === 'i' ? 'I' : matchCase(pronoun, lower);
    const wasWere = ['i', 'he', 'she', 'it'].includes(lower) ? 'was' : 'were';
    const sinceIndex = match.index + match[0].toLowerCase().lastIndexOf('since');
    const sinceWord = text.slice(sinceIndex, sinceIndex + 5);
    const replacement = `${matchCase(sinceWord, 'since')} ${pronounText} ${wasWere} ${match[4]}`;
    emit(
      out,
      text,
      'AGR-SINCE-PAST-001',
      sinceIndex,
      match.index + match[0].length,
      replacement,
      0.98,
      'TNS',
      `A present-perfect span starting in the past takes a past-tense "since" clause: "${pronounText} ${wasWere} ${match[4]}".`
    );
  }

  // "if he will come tomorrow" -> "if he comes tomorrow".
  const ifWill =
    /\bif\s+(I|you|he|she|it|we|they)\s+will\s+([a-z]+)\b/gi;
  while ((match = ifWill.exec(text)) !== null) {
    const pronoun = match[1];
    const pronounLower = pronoun.toLowerCase();
    const base = match[2].toLowerCase();
    if (!BASE_VERBS.has(base)) continue;
    const rest = text.slice(match.index);
    const endMatch = /[.!?]/.exec(rest);
    const sentenceWindow = endMatch
      ? rest.slice(0, endMatch.index)
      : rest.slice(0, 160);
    const futureTime = /\b(tomorrow|next\s+\w+|soon|later|tonight)\b/i.test(sentenceWindow);
    const mainWill = /,.*\bwill\b/i.test(sentenceWindow);
    if (!futureTime && !mainWill) continue;
    const present =
      base === 'be'
        ? pronounLower === 'i'
          ? 'am'
          : ['he', 'she', 'it'].includes(pronounLower)
            ? 'is'
            : 'are'
        : ['he', 'she', 'it'].includes(pronounLower)
          ? thirdPersonSingular(base)
          : base;
    const ifWord = matchCase(match[0].split(/\s/)[0], 'if');
    const pronounText = pronounLower === 'i' ? 'I' : matchCase(pronoun, pronounLower);
    const replacement = `${ifWord} ${pronounText} ${present}`;
    emit(
      out,
      text,
      'COND-IF-WILL-PRESENT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'COND',
      'A future conditional protasis takes the present simple, not "will".'
    );
  }

  // "there is also many exceptions" -> "there are also many exceptions".
  const thereIsAdverbPlural =
    /\bthere\s+(is|was)\s+(also\s+|still\s+|now\s+|often\s+|usually\s+)?(many|several|multiple|numerous|various|two|three|four|five|six|seven|eight|nine|ten|both|few|a\s+few)\s+([a-z]+s)\b/gi;
  while ((match = thereIsAdverbPlural.exec(text)) !== null) {
    if (!isPluralNoun(match[4])) continue;
    const replacement = `${matchCase(match[0].slice(0, 5), 'there')} ${match[1].toLowerCase() === 'is' ? 'are' : 'were'} ${match[2] ?? ''}${match[3]} ${match[4]}`.replace(/\s+/g, ' ');
    emit(
      out,
      text,
      'AGR-THERE-IS-QUANT-PLURAL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      'Expletive "there" agrees with its plural complement: "there are ...".'
    );
  }

  // "entered the lab, checks the equipment, and then started" ->
  // "entered the lab, checked the equipment, and then started".
  const listTenseShift =
    /\b([a-z]+ed)\s+([^.;!?]*?),\s+([a-z]+s)\s+([^.;!?]*?),\s+and\s+then\s+([a-z]+ed)\b/g;
  while ((match = listTenseShift.exec(text)) !== null) {
    const middle = match[3];
    const base = baseVerbFromThirdPerson(middle);
    if (!base) continue;
    const past = matchCase(middle, baseToPastTense(base));
    if (past === middle) continue;
    const replacement = `${match[1]} ${match[2]}, ${past} ${match[4]}, and then ${match[5]}`;
    emit(
      out,
      text,
      'TENSE-COORD-LIST-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'TNS',
      `A verb coordinated with past-tense list items takes the past tense: "${past}".`
    );
  }
}

function addVerbPatternCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "made me to rewrite" / "let him to leave" -> bare infinitive.
  const causativeTo =
    /\b(made|let|make|makes|lets)\s+(me|him|her|us|them|you|it|(?:the\s+)?(?:students?|workers?|employees?|children|people|participants?|researchers?|authors?|members?|team|staff))\s+to\s+([a-z]+)\b/gi;
  while ((match = causativeTo.exec(text)) !== null) {
    const verb = match[3].toLowerCase();
    if (!BASE_VERBS.has(verb)) continue;
    const replacement = `${match[1]} ${match[2]} ${match[3]}`;
    emit(
      out,
      text,
      'VAL-CAUSATIVE-BARE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `The causative "${match[1]}" takes a bare infinitive, not "to ${match[3]}".`
    );
  }

  // "worth to mention" -> "worth mentioning".
  const worthTo = /\bworth\s+to\s+([a-z]+)\b/gi;
  while ((match = worthTo.exec(text)) !== null) {
    const verb = match[1].toLowerCase();
    if (!BASE_VERBS.has(verb)) continue;
    const worthWord = matchCase(match[0].split(/\s/)[0], 'worth');
    const replacement = `${worthWord} ${toGerund(verb)}`;
    emit(
      out,
      text,
      'VAL-WORTH-GERUND-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      '"Worth" takes a gerund complement: "worth mentioning".'
    );
  }

  // "suggested to go" -> "suggested going".
  const suggestTo = /\b(suggest|suggests|suggested|recommend|recommends|recommended)\s+to\s+([a-z]+)\b/gi;
  while ((match = suggestTo.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    if (!BASE_VERBS.has(verb)) continue;
    const replacement = `${match[1]} ${toGerund(verb)}`;
    emit(
      out,
      text,
      'VAL-SUGGEST-GERUND-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `"${match[1]}" takes a gerund, not "to + verb".`
    );
  }

  // "postponed to leave" / "keeps to interrupt" -> gerund complement.
  // "practice/practise to improve" is excluded: it is a legitimate purpose
  // infinitive ("I practice in order to improve").
  const gerundOnlyVerbs =
    /\b(postpone|postpones|postponed|consider|considers|considered|deny|denies|denied|risk|risks|risked|delay|delays|delayed|admit|admits|admitted|resist|resists|resisted|tolerate|tolerates|tolerated|keep|keeps|kept|miss|misses|missed|mention|mentions|mentioned|appreciate|appreciates|appreciated|quit|quits)\s+to\s+([a-z]+)\b/gi;
  while ((match = gerundOnlyVerbs.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    if (!BASE_VERBS.has(verb) || verb.endsWith('ing')) continue;
    const replacement = `${match[1]} ${matchCase(match[1], toGerund(verb))}`;
    emit(
      out,
      text,
      'VAL-GERUND-EXT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `"${match[1]}" takes a gerund complement: "${match[1]} ${toGerund(verb)}".`
    );
  }

  // "insisted to pay" -> "insisted on paying".
  const insistTo = /\b(insists|insisted|insist)\s+to\s+([a-z]+)\b/gi;
  while ((match = insistTo.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    if (!BASE_VERBS.has(verb) || verb.endsWith('ing')) continue;
    const replacement = `${match[1]} on ${matchCase(match[1], toGerund(verb))}`;
    emit(
      out,
      text,
      'VAL-INSIST-ON-GERUND-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      '"Insist" selects "on" before a gerund: "insisted on paying".'
    );
  }

  // "am used to work" -> "am used to working". Restrict to present-tense
  // human subjects and a following adjunct/end so passive "is used to carry
  // out" (an instrument or person employed for a task) is left alone.
  const beUsedTo =
    /\b(i|you|we|they|he|she)\s+(am|is|are)\s+used\s+to\s+([a-z]+)\b(?=\s*(?:[.,;:!?]|$|\b(?:at|in|on|during|every|after|before|when|while|here|there|alone|together|up|down|out|off|over|around|away|back|early|late)\b))/gi;
  while ((match = beUsedTo.exec(text)) !== null) {
    const verb = match[3].toLowerCase();
    if (!BASE_VERBS.has(verb)) continue;
    if (verb.endsWith('ing')) continue;
    // With a particle ("wake up"), make sure the following word is not a
    // direct object: "She is used to wake up early" is habitual, while
    // "He is used to carry out tests" is a passive purpose frame.
    const after = text.slice(match.index + match[0].length);
    const particle = /^\s+(up|down|out|off|over|around|away|back)\b/i.exec(after);
    if (particle) {
      const rest = after.slice(particle[0].length);
      const nextWord = /^\s*([a-z]+)/i.exec(rest);
      const allowedAfterParticle = new Set([
        'early', 'late', 'at', 'in', 'on', 'during', 'every', 'after', 'before',
        'when', 'while', 'here', 'there', 'alone', 'together', 'and', 'but',
      ]);
      if (nextWord && !allowedAfterParticle.has(nextWord[1].toLowerCase())) continue;
    }
    const replacement = `${match[1]} ${match[2]} used to ${toGerund(verb)}`;
    emit(
      out,
      text,
      'VAL-BE-USED-TO-GERUND-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      '"Be used to" (be accustomed to) takes a gerund: "used to working".'
    );
  }

  // "is to discussing" -> "is to discuss".
  const isToGerund = /\bis\s+to\s+([a-z]+ing)\b/gi;
  while ((match = isToGerund.exec(text)) !== null) {
    const base = baseFromGerund(match[1]);
    if (!base) continue;
    const isCapitalized = /^I/.test(match[0]);
    const replacement = `${isCapitalized ? 'Is' : 'is'} to ${base}`;
    emit(
      out,
      text,
      'SYN-INFINITIVE-GERUND-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `The infinitival "to" takes the base verb "${base}", not the gerund "${match[1]}".`
    );
  }

  // "has thirty years" -> "is thirty years old". Only for human subjects;
  // "The project has two years remaining" is not an age statement.
  const ageHave =
    /\b(has|have|had)\s+(\d+|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|eighteen|nineteen|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)(?:\s+(one|two|three|four|five|six|seven|eight|nine))?\s+years?\b(?!\s+(?:of|old)\b|['’])/gi;
  while ((match = ageHave.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 40), match.index);
    if (
      !/\b(?:he|she|i|you|we|they|sister|brother|mother|father|friend|son|daughter|cousin|uncle|aunt|grandmother|grandfather|wife|husband|child|boy|girl|man|woman|teacher|student|professor|doctor|author|researcher|manager|colleague|neighbour|neighbor)\s*$/i.test(
        before
      )
    ) {
      continue;
    }
    const copula = match[1].toLowerCase() === 'has' ? 'is' : match[1].toLowerCase() === 'have' ? 'are' : 'was';
    const number = match[3] ? `${match[2]} ${match[3]}` : match[2];
    const replacement = `${matchCase(match[1], copula)} ${number} years old`;
    emit(
      out,
      text,
      'VAL-AGE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      'Age is expressed with "be ... years old", not "have ... years".'
    );
  }
}

function addAdverbAndWordOrderCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "sings very good" -> "sings very well".
  const veryGood = /\b([a-z]+(?:s|ed|ing))\s+very\s+good\b/gi;
  while ((match = veryGood.exec(text)) !== null) {
    const preceding = match[1].toLowerCase();
    if (PERCEPTION_OR_COPULA_VERBS.has(preceding)) continue;
    const replacement = `${match[1]} very well`;
    emit(
      out,
      text,
      'ADV-GOOD-WELL-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ADV',
      'A verb is modified by the adverb "well", not the adjective "good".'
    );
  }

  // "runs quick" -> "runs quickly".
  const flatAdverb = new RegExp(
    `\\b([a-z]+(?:s|ed|ing))\\s+(${Object.keys(ADVERB_FROM_ADJECTIVE).join('|')})\\b(?=\\s*(?:[.,;:!?]|$))`,
    'gim'
  );
  while ((match = flatAdverb.exec(text)) !== null) {
    const preceding = match[1].toLowerCase();
    if (PERCEPTION_OR_COPULA_VERBS.has(preceding)) continue;
    const adverb = ADVERB_FROM_ADJECTIVE[match[2].toLowerCase()];
    if (!adverb) continue;
    const replacement = `${match[1]} ${adverb}`;
    emit(
      out,
      text,
      'ADV-FLAT-MANNER-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ADV',
      `A manner verb takes the -ly adverb "${adverb}", not the flat adjective "${match[2]}".`
    );
  }

  // "speaks fluently English" -> "speaks English fluently". The language must
  // be the direct object (sentence-final or followed by an adjunct), not an
  // attributive modifier as in "explained clearly English grammar".
  const adverbBeforeLanguage =
    /\b([a-z]+(?:s|ed))\s+([a-z]+ly)\s+(English|French|Arabic|Spanish|German|Italian|Chinese|Japanese|Russian|Portuguese|Turkish)\b(?=\s*(?:[.,;:!?]|$|\b(?:fluently|well|every|at|in|with|for|to|and|but|because|since|when|while)\b))/g;
  while ((match = adverbBeforeLanguage.exec(text)) !== null) {
    if (PERCEPTION_OR_COPULA_VERBS.has(match[1].toLowerCase())) continue;
    const replacement = `${match[1]} ${match[3]} ${match[2]}`;
    emit(
      out,
      text,
      'WORD-ORDER-ADVERB-OBJECT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ADV',
      `The object "${match[3]}" stays next to its verb; the adverb follows it: "${match[3]} ${match[2]}".`
    );
  }

  // "always I drink tea" -> "I always drink tea". Other frequency adverbs
  // ("Usually I...", "Sometimes I...") are acceptable fronted in formal prose,
  // so only "always" is rewritten deterministically.
  const frontedFrequency =
    /(\band\s+)?\b(always)\s+(i|you|he|she|we|they)\s+/gi;
  while ((match = frontedFrequency.exec(text)) !== null) {
    const prefix = match[1] ?? '';
    const adverb = match[2].toLowerCase();
    const subjectStart = match.index + prefix.length;
    const atSentenceStart = isSentenceStart(text, subjectStart);
    const subject = atSentenceStart
      ? match[3].charAt(0).toUpperCase() + match[3].slice(1).toLowerCase()
      : match[3];
    const subjectText = match[3].toLowerCase() === 'i' ? 'I' : subject;
    const replacement = `${prefix}${subjectText} ${adverb} `;
    emit(
      out,
      text,
      'WORD-ORDER-FREQ-ADVERB-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ADV',
      `A frequency adverb follows the subject: "${subject} ${adverb}".`
    );
  }

  // "Rarely he explains" -> "Rarely does he explain".
  const negativeInversion =
    /\b(Rarely|Seldom|Never|Hardly|Scarcely|rarely|seldom|never|hardly|scarcely)\s+(he|she|it|they|we|you|I)\s+([a-z]+)\b/g;
  while ((match = negativeInversion.exec(text)) !== null) {
    const adverb = match[1];
    const pronoun = match[2];
    const verb = match[3].toLowerCase();
    const auxiliaryWords = new Set([
      'is', 'are', 'was', 'were', 'has', 'have', 'had', 'can', 'could',
      'will', 'would', 'should', 'may', 'might', 'must', 'do', 'does', 'did',
    ]);
    if (auxiliaryWords.has(verb)) {
      const needsDo = ['do', 'does', 'did'].includes(verb);
      const replacement = needsDo
        ? `${adverb} ${match[3]} ${pronoun} do`
        : `${adverb} ${match[3]} ${pronoun}`;
      emit(
        out,
        text,
        'SYN-NEG-INVERSION-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'SYN',
        `A fronted negative adverb triggers subject-auxiliary inversion: "${replacement}".`
      );
      continue;
    }
    if (PERCEPTION_OR_COPULA_VERBS.has(verb)) continue;
    let auxiliary: string;
    let base: string | null;
    if (baseVerbFromPast(verb) && /(?:ed|ew|ought|elt|ade|ook|ave|ote|ent|egan|aw)$/.test(verb)) {
      base = baseVerbFromPast(verb);
      auxiliary = 'did';
    } else if (['he', 'she', 'it'].includes(pronoun.toLowerCase())) {
      base = baseVerbFromThirdPerson(verb);
      if (!base) continue;
      auxiliary = 'does';
    } else {
      const fromPresent = baseFromPresent(verb);
      if (!fromPresent) {
        // A bare present base form after a plural/first/second subject.
        base = BASE_VERBS.has(verb) ? verb : null;
        if (!base) continue;
      } else {
        base = fromPresent;
      }
      auxiliary = 'do';
    }
    if (!base) continue;
    const replacement = `${adverb} ${auxiliary} ${pronoun} ${base}`;
    emit(
      out,
      text,
      'SYN-NEG-INVERSION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A fronted negative adverb triggers question-word-order inversion: "${adverb} ${auxiliary} ${pronoun} ${base}".`
    );
  }

  // "No sooner we had left" -> "No sooner had we left";
  // "Hardly he had arrived" -> "Hardly had he arrived".
  const noSoonAux =
    /\b(No sooner|Hardly|Scarcely)\s+(I|you|he|she|it|we|they)\s+(had|have|has|did|do|does|was|were|is|are|will|would|can|could|should)\b/g;
  while ((match = noSoonAux.exec(text)) !== null) {
    const needsDo = ['do', 'does', 'did'].includes(match[3].toLowerCase());
    const replacement = needsDo
      ? `${match[1]} ${match[3]} ${match[2]} do`
      : `${match[1]} ${match[3]} ${match[2]}`;
    emit(
      out,
      text,
      'SYN-NEG-INVERSION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A fronted negative phrase triggers subject-auxiliary inversion: "${replacement}".`
    );
  }

  // "Only then I realized" -> "Only then did I realize".
  const onlyThen =
    /\b(Only\s+(?:then|later|recently|afterwards|yesterday))\s+(I|you|he|she|it|we|they)\s+([a-z]+)\b/g;
  while ((match = onlyThen.exec(text)) !== null) {
    const pronoun = match[2];
    const verb = match[3].toLowerCase();
    if (['do', 'does', 'did'].includes(verb)) {
      const replacement = `${match[1]} ${match[3]} ${pronoun} do`;
      emit(
        out,
        text,
        'SYN-NEG-INVERSION-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'SYN',
        `A fronted restrictive phrase triggers do-support inversion: "${replacement}".`
      );
      continue;
    }
    if (
      [
        'is', 'are', 'was', 'were', 'has', 'have', 'had', 'can', 'could', 'will',
        'would', 'should', 'may', 'might', 'must',
      ].includes(verb)
    ) {
      const replacement = `${match[1]} ${match[3]} ${pronoun}`;
      emit(
        out,
        text,
        'SYN-NEG-INVERSION-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'SYN',
        `A fronted restrictive phrase triggers subject-auxiliary inversion: "${replacement}".`
      );
      continue;
    }
    const support = doSupportFor(pronoun, verb);
    if (!support) continue;
    const replacement = `${match[1]} ${support.auxiliary} ${pronoun} ${support.base}`;
    emit(
      out,
      text,
      'SYN-NEG-INVERSION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A fronted restrictive phrase triggers do-support inversion: "${replacement}".`
    );
  }

  // "Hardly he ever comes late" -> "Hardly does he ever come late".
  const hardlyEver =
    /\b(Hardly|Scarcely|Barely)\s+(I|you|he|she|it|we|they)\s+ever\s+([a-z]+)\b/g;
  while ((match = hardlyEver.exec(text)) !== null) {
    const pronoun = match[2];
    const verb = match[3].toLowerCase();
    if (['do', 'does', 'did'].includes(verb)) {
      const replacement = `${match[1]} ${match[3]} ${pronoun} ever do`;
      emit(
        out,
        text,
        'SYN-NEG-INVERSION-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'SYN',
        `A fronted negative adverb triggers do-support inversion: "${replacement}".`
      );
      continue;
    }
    if (
      ['is', 'are', 'was', 'were', 'has', 'have', 'had', 'can', 'could', 'will', 'would', 'should', 'may', 'might', 'must'].includes(
        verb
      )
    ) {
      const replacement = `${match[1]} ${match[3]} ${pronoun} ever`;
      emit(
        out,
        text,
        'SYN-NEG-INVERSION-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'SYN',
        `A fronted negative adverb triggers subject-auxiliary inversion: "${replacement}".`
      );
      continue;
    }
    const support = doSupportFor(pronoun, verb);
    if (!support) continue;
    const replacement = `${match[1]} ${support.auxiliary} ${pronoun} ever ${support.base}`;
    emit(
      out,
      text,
      'SYN-NEG-INVERSION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A fronted negative adverb triggers do-support inversion: "${replacement}".`
    );
  }
}

function addClauseStructureCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "Although ..., but ..." -> drop the redundant "but".
  const althoughBut = /\b(Although|Though)\b([^.;!?]*?),\s*but\b/gi;
  while ((match = althoughBut.exec(text)) !== null) {
    const replacement = `${match[1]}${match[2]},`;
    emit(
      out,
      text,
      'SYN-CORRELATIVE-BUT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.99,
      'SYN',
      'A concessive "although/though" clause cannot be paired with "but".'
    );
  }

  // "Because ..., so ..." -> drop the redundant "so".
  const becauseSo = /\b(Because)\b([^.;!?]*?),\s*so\b/gi;
  while ((match = becauseSo.exec(text)) !== null) {
    const replacement = `${match[1]}${match[2]},`;
    emit(
      out,
      text,
      'SYN-CORRELATIVE-SO-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.99,
      'SYN',
      'A causal "because" clause cannot be paired with "so".'
    );
  }

  // "Despite he was tired" -> "Although he was tired".
  const despiteClause =
    /\b(Despite|In spite of)\s+(he|she|it|they|we|you|I)\s+(was|were|is|are|had|has|have|did|does|do|could|would|should|can|will|might|must)\b/gi;
  while ((match = despiteClause.exec(text)) !== null) {
    const conjunction = matchCase(match[1], 'although');
    const replacement = `${conjunction} ${match[2]} ${match[3]}`;
    emit(
      out,
      text,
      'SYN-DESPITE-CLAUSE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      '"Despite" is a preposition; a finite clause takes the conjunction "although".'
    );
  }

  // "because of the team was late" -> "because the team was late".
  const becauseOfClause =
    /\bbecause\s+of\s+(the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+([a-z]+)\s+(was|were|is|are|had|has|have|did|does|do)\b/gi;
  while ((match = becauseOfClause.exec(text)) !== null) {
    const because = matchCase(match[0].split(/\s/)[0], 'because');
    const replacement = `${because} ${match[1]} ${match[2]} ${match[3]}`;
    emit(
      out,
      text,
      'SYN-BECAUSE-OF-CLAUSE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      '"Because of" is a preposition; a finite clause takes "because".'
    );
  }

  // "He is teacher" -> "He is a teacher".
  const professionSet = PROFESSIONS.join('|');
  const copulaProfession = new RegExp(
    `\\b(he|she|it|i|you|we|they)\\s+(is|are|am|was|were)\\s+(${professionSet})\\b`,
    'gi'
  );
  while ((match = copulaProfession.exec(text)) !== null) {
    const pronoun = match[1].toLowerCase() === 'i'
      ? 'I'
      : matchCase(match[1], match[1].toLowerCase());
    const noun = match[3].toLowerCase();
    const article = indefiniteArticle(noun);
    const nounText = matchCase(match[3], noun);
    const replacement = `${pronoun} ${match[2]} ${article} ${nounText}`;
    emit(
      out,
      text,
      'ART-MISSING-INDEFINITE-PROFESSION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ART',
      `A singular countable profession noun after a copula takes the indefinite article "${article}".`
    );
  }

  // "as engineer" -> "as an engineer".
  const asProfession = new RegExp(`\\bas\\s+(${professionSet})\\b`, 'gi');
  while ((match = asProfession.exec(text)) !== null) {
    const noun = match[1].toLowerCase();
    const article = indefiniteArticle(noun);
    const asWord = matchCase(match[0].split(/\s/)[0], 'as');
    const replacement = `${asWord} ${article} ${match[1]}`;
    emit(
      out,
      text,
      'ART-MISSING-INDEFINITE-PROFESSION-002',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ART',
      `A singular countable profession noun after "as" takes the indefinite article "${article}".`
    );
  }
}

function addArticleAndExistentialCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "bought book" / "gave presentation" -> insert the indefinite article.
  const objectNouns =
    'book|presentation|report|paper|pen|car|house|talk|lecture|speech|gift|lesson|test|job|position|degree|chance|problem|question|result|idea|plan|decision|mistake|choice|comment|suggestion|recommendation|answer|example|warning|message|call|meeting|trip|journey|visit|party|seat|role|method|solution|approach|tool|device|machine|system|model|theory|hypothesis';
  const bareObject = new RegExp(
    `\\b(bought|gave|made|took|wrote|read|found|saw|had|got|sent|brought|held|left|built|kept|ordered|offered|received|prepared|delivered|presented)\\s+(${objectNouns})\\b`,
    'gi'
  );
  while ((match = bareObject.exec(text)) !== null) {
    const noun = match[2].toLowerCase();
    const article = indefiniteArticle(noun);
    const replacement = `${match[1]} ${article} ${match[2]}`;
    emit(
      out,
      text,
      'ART-MISSING-INDEFINITE-OBJECT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ART',
      `A singular countable object noun takes the indefinite article "${article}".`
    );
  }

  // "The knowledge is power, and the life is often hard." -> drop the generic
  // definite article before an abstract mass noun used in a general statement.
  const genericArticle = new RegExp(
    `\\b(The|the)\\s+(${GENERIC_ABSTRACT_NOUNS.join('|')})\\s+(is|are|was|were|has|have|makes|becomes)\\b`,
    'g'
  );
  while ((match = genericArticle.exec(text)) !== null) {
    let noun = match[2];
    if (isSentenceStart(text, match.index)) {
      noun = noun.charAt(0).toUpperCase() + noun.slice(1);
    }
    const replacement = `${noun} ${match[3]}`;
    emit(
      out,
      text,
      'ART-ABSTRACT-MASS-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ART',
      `A generic abstract statement takes no definite article: "${noun} ${match[3]}".`
    );
  }

  // "Is important to note" -> "It is important to note".
  const itExtraposition =
    /\bIs\s+(important|necessary|essential|crucial|clear|obvious|likely|possible|difficult|easy|hard|true|interesting|surprising|reasonable|natural)\s+to\b/g;
  while ((match = itExtraposition.exec(text)) !== null) {
    if (!isSentenceStart(text, match.index)) continue;
    // "Is important to note ...?" is a question missing "it"; a declarative
    // extraposition rewrite would leave the wrong illocutionary form.
    const sentenceEnd = /[.!?]/.exec(text.slice(match.index));
    if (sentenceEnd && sentenceEnd[0] === '?') continue;
    const replacement = `It is ${match[1]} to`;
    emit(
      out,
      text,
      'SYN-IT-EXTRAPOSITION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      'Extraposition requires the dummy subject "it": "It is important to ...".'
    );
  }

  // "exist many reasons" -> "there are many reasons".
  const bareExistential = /\bexist\s+(many|several|numerous|some|few)\s+([a-z]+)\b/gi;
  while ((match = bareExistential.exec(text)) !== null) {
    const sentenceStart = isSentenceStart(text, match.index);
    if (!sentenceStart) {
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      // Skip "there exist ..." and modal/auxiliary uses such as "may exist
      // many reasons", which already have a grammatical finite frame.
      if (
        /\b(?:there|may|might|can|could|will|would|shall|should|must|does|do|did|to|not)\s+$/i.test(
          before
        )
      ) {
        continue;
      }
    }
    if (!isPluralNoun(match[2])) continue;
    const there = sentenceStart ? 'There' : 'there';
    const replacement = `${there} are ${match[1]} ${match[2]}`;
    emit(
      out,
      text,
      'SYN-EXISTENTIAL-THERE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      'Existential "many/several ..." requires the expletive "there are": "there are many ...".'
    );
  }
}

function addNonFinitenessCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "She not coming today" -> "She is not coming today".
  const pronounNotGerund = /\b(i|you|he|she|it|we|they)\s+not\s+([a-z]+ing)\b/gi;
  while ((match = pronounNotGerund.exec(text)) !== null) {
    const pronoun = match[1];
    const lower = pronoun.toLowerCase();
    const pronounText = lower === 'i' ? 'I' : matchCase(pronoun, lower);
    const after = text.slice(match.index + match[0].length);
    // Leave absolute participial clauses ("He not knowing the answer, ...")
    // and gerund subjects ("It not working is a problem") alone.
    if (/^\s*,/.test(after)) continue;
    const commaAt = after.indexOf(',');
    if (commaAt >= 0) {
      const afterComma = after.slice(commaAt + 1).trimStart();
      // An absolute participial adjunct ("He not knowing the answer, he ...")
      // continues with a new clause subject, not a coordinating conjunction.
      if (
        !/^(?:and|but|so|or|yet|nor)\b/i.test(afterComma) &&
        /^(?:i|you|he|she|it|we|they|the|a|an|this|that|these|those|my|his|her|our|their)\b/i.test(
          afterComma
        )
      ) {
        continue;
      }
    }
    if (
      /^\s*(?:is|are|was|were|seems|means|makes|becomes|would|could|should|will|can|may|might|has|have|had)\b/i.test(
        after
      )
    ) {
      continue;
    }
    const be = lower === 'i' ? 'am' : ['he', 'she', 'it'].includes(lower) ? 'is' : 'are';
    const replacement = `${pronounText} ${be} not ${match[2]}`;
    emit(
      out,
      text,
      'SYN-AUX-MISSING-NEG-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A negated progressive needs the auxiliary "${be}": "${pronounText} ${be} not ${match[2]}".`
    );
  }

  // "they been working" -> "they have been working".
  const pronounBeenGerund = /\b(i|you|he|she|it|we|they)\s+been\s+([a-z]+ing)\b/gi;
  while ((match = pronounBeenGerund.exec(text)) !== null) {
    const pronoun = match[1];
    const lower = pronoun.toLowerCase();
    const pronounText = lower === 'i' ? 'I' : matchCase(pronoun, lower);
    const auxiliary = ['he', 'she', 'it'].includes(lower) ? 'has' : 'have';
    const replacement = `${pronounText} ${auxiliary} been ${match[2]}`;
    emit(
      out,
      text,
      'SYN-AUX-MISSING-PERFECT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A present perfect progressive needs "have/has": "${pronounText} ${auxiliary} been ${match[2]}".`
    );
  }

  // "Write papers in English are difficult" -> "Writing papers in English is difficult".
  // Restricted to a small verb + generic-object whitelist so sentence-initial
  // noun compounds ("Use cases are ...", "Read receipts are ...") are untouched.
  const gerundSubject =
    /\b(Write|Read|Learn|Study|Speak|Play|Teach|Collect|Analyse|Analyze|Take|Solve|Discuss)\s+(papers?|books?|articles?|essays?|reports?|poems?|letters?|notes?|stories|novels?|exams?|tests?|lessons?|courses?|subjects?|languages?|English|French|Arabic|Spanish|Chinese|Japanese|German|Italian|Russian|Portuguese|Turkish|football|basketball|tennis|chess|music|piano|guitar|sports|games|research|science|mathematics|math|history|literature|grammar|vocabulary|data|samples?|evidence|responses?)\b([^.;!?]*?)\s+are\b/g;
  while ((match = gerundSubject.exec(text)) !== null) {
    if (!isSentenceStart(text, match.index)) continue;
    if (
      /\b(?:that|which|who|whom|whose|is|are|was|were|has|have|had|do|does|did|can|could|will|would|should|may|might|must)\b/i.test(
        match[3]
      )
    ) {
      continue;
    }
    const gerundPhrase = toGerund(match[1].toLowerCase());
    const capitalized = gerundPhrase.charAt(0).toUpperCase() + gerundPhrase.slice(1);
    const replacement = `${capitalized} ${match[2]}${match[3]} is`;
    emit(
      out,
      text,
      'SYN-GERUND-SUBJECT-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      'An activity subject takes the gerund, which is singular: "Writing papers ... is".'
    );
  }

  // "not enough qualified" -> "not qualified enough". Only when the adjective
  // is predicative (sentence-final or followed by an infinitival/prepositional
  // complement), not attributive as in "not enough trained staff".
  const enoughBeforeAdjective =
    /\bnot\s+enough\s+([a-z]+)\b(?=\s*(?:[.,;:!?]|$|to\b|for\b))/gi;
  while ((match = enoughBeforeAdjective.exec(text)) !== null) {
    const word = match[1].toLowerCase();
    if (!ENOUGH_ADJECTIVE_SUFFIX.test(word) && !ENOUGH_SHORT_ADJECTIVES.has(word)) continue;
    const replacement = `not ${match[1]} enough`;
    emit(
      out,
      text,
      'WORD-ORDER-ENOUGH-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ADV',
      `"Enough" follows an adjective: "${match[1]} enough".`
    );
  }

  // "He is enough intelligent to pass" -> "He is intelligent enough to pass".
  const enoughAfterCopula =
    /\b(is|are|was|were|am)\s+enough\s+([a-z]+)\b(?=\s+to\b)/gi;
  while ((match = enoughAfterCopula.exec(text)) !== null) {
    const word = match[2].toLowerCase();
    if (!ENOUGH_ADJECTIVE_SUFFIX.test(word) && !ENOUGH_SHORT_ADJECTIVES.has(word)) continue;
    const replacement = `${match[1]} ${match[2]} enough`;
    emit(
      out,
      text,
      'WORD-ORDER-ENOUGH-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'ADV',
      `"Enough" follows an adjective: "${match[2]} enough".`
    );
  }
}

function addWordQuestionCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  // "Why you rejected the paper?" -> "Why did you reject the paper?".
  const whPast =
    /\b(Why|When|Where|How)\s+(you|he|she|they|we|I)\s+([a-z]+)\b([^?]*)\?/g;
  let match: RegExpExecArray | null;
  while ((match = whPast.exec(text)) !== null) {
    if (!isSentenceStart(text, match.index)) continue;
    const past = match[3].toLowerCase();
    const base = baseVerbFromPast(past);
    if (!base) continue;
    const replacement = `${match[1]} did ${match[2]} ${base}${match[4]}?`;
    emit(
      out,
      text,
      'SYN-WH-QUESTION-DO-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `A past-tense wh-question requires do-support: "${match[1]} did ${match[2]} ${base}".`
    );
  }
}

export function analyzeCoverageGaps(
  text: string,
  protectedSpans: Array<{ start: number; end: number; kind?: string }> = []
): CorrectionCandidate[] {
  const candidates: CorrectionCandidate[] = [];
  if (!text.trim()) return candidates;

  addWordFormCandidates(text, candidates);
  addPronounCaseCandidates(text, candidates);
  addMeasureAndQuantifierCandidates(text, candidates);
  addTenseAndAgreementCandidates(text, candidates);
  addVerbPatternCandidates(text, candidates);
  addAdverbAndWordOrderCandidates(text, candidates);
  addClauseStructureCandidates(text, candidates);
  addArticleAndExistentialCandidates(text, candidates);
  addNonFinitenessCandidates(text, candidates);
  addWordQuestionCandidates(text, candidates);

  const seen = new Set<string>();
  const filtered: CorrectionCandidate[] = [];
  for (const candidate of candidates) {
    if (candidate.original === candidate.replacement) continue;
    const overlaps = protectedSpans.some(
      (span) => Math.max(candidate.start, span.start) < Math.min(candidate.end, span.end)
    );
    if (overlaps) continue;
    const key = `${candidate.start}:${candidate.end}:${candidate.replacement}:${candidate.ruleId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    filtered.push(candidate);
  }
  return filtered;
}

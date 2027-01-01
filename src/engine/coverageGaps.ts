/**
 * Targeted broad-coverage gap families.
 *
 * These detectors complement `broadCoverage.ts` for error families that are
 * structural but can be recognised deterministically from the surface frame.
 * Every candidate carries its own rule id so it can be certified and evidenced
 * independently; protected spans are filtered by the caller.
 */
import { CorrectionCandidate } from './types';
import { analyzeComplexAgreementCandidates } from './complexAgreementCoverage';
import { analyzeL1TransferCandidates } from './l1TransferCoverage';
import {
  agreeVerb,
  baseFromGerund,
  baseFromIrregular,
  baseFromPresent,
  IRREGULAR_VERBS,
  isCountPlural,
  presentVerbInfo,
  thirdPersonSingular,
  gerund as toGerund,
} from './morphology';
import {
  IRREGULAR_PLURALS,
  MASS_NOUN_PLURALS,
  SINGULAR_LOOKING_PLURALS,
  isMassNoun,
} from './lexicon';
import {
  baseToPastParticiple,
  baseToPastTense,
  isPastParticipleToken,
} from './danglingModifiers';
import { isKnownWord } from './spellcheck';
import nlp from 'compromise';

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
  'steal', 'imagine', 'lose', 'remember', 'choose', 'promise', 'offer', 'manage', 'fail', 'pretend', 'claim',
  'tend', 'hesitate', 'struggle', 'insist', 'wake',
  'collaborate', 'cooperate', 'negotiate', 'participate', 'specialize', 'specialise',
  'concentrate', 'focus', 'rely', 'depend',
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
  'good', 'bad', 'big', 'small', 'old', 'young', 'new', 'strong', 'weak', 'tall',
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

// Words that can follow a pluralized reciprocal ("each others", "one anothers")
// when it is a plain object rather than a possessive: "They help each others
// often", "Each others were late". Any other word is read as the possessed
// noun: "each others books" -> "each other's books".
const RECIPROCAL_NON_POSSESSIVE_NEXT: ReadonlySet<string> = new Set([
  // Auxiliaries and modals.
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should', 'may',
  'might', 'must', "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't",
  "weren't", "can't", "couldn't", "won't", "wouldn't", "shouldn't", "mustn't",
  // Lexical verbs that commonly follow a reciprocal object.
  'go', 'goes', 'went', 'come', 'comes', 'came', 'get', 'gets', 'got', 'make',
  'makes', 'made', 'take', 'takes', 'took', 'give', 'gives', 'gave', 'know',
  'knows', 'knew', 'think', 'thinks', 'thought', 'see', 'sees', 'saw', 'look',
  'looks', 'looked', 'feel', 'feels', 'felt', 'seem', 'seems', 'seemed',
  'become', 'becomes', 'became', 'remain', 'remains', 'remained', 'stay',
  'stays', 'stayed', 'live', 'lived', 'work', 'worked', 'play', 'plays',
  'played', 'talk', 'talks', 'talked', 'speak', 'speaks', 'spoke', 'argue',
  'argues', 'argued', 'fight', 'fights', 'fought', 'agree', 'agrees', 'agreed',
  'disagree', 'disagrees', 'disagreed', 'help', 'helps', 'helped', 'support',
  'supports', 'supported', 'trust', 'trusts', 'trusted', 'respect', 'respects',
  'respected', 'love', 'loves', 'loved', 'like', 'likes', 'liked', 'hate',
  'hates', 'hated', 'meet', 'meets', 'met', 'share', 'shares', 'shared',
  'compete', 'competes', 'competed', 'learn', 'learns', 'learned', 'learnt',
  'teach', 'teaches', 'taught', 'keep', 'keeps', 'kept', 'let', 'lets', 'call',
  'calls', 'called', 'text', 'texts', 'texted', 'email', 'emails', 'emailed',
  'contact', 'contacts', 'contacted', 'greet', 'greets', 'greeted', 'hug',
  'hugs', 'hugged', 'kiss', 'kisses', 'kissed', 'marry', 'marries', 'married',
  'date', 'dates', 'dated', 'blame', 'blames', 'blamed', 'thank', 'thanks',
  'thanked', 'forgive', 'forgives', 'forgave', 'understand', 'understands',
  'understood', 'annoy', 'annoys', 'annoyed', 'bother', 'bothers', 'bothered',
  'hurt', 'hurts', 'tease', 'teases', 'teased', 'encourage', 'encourages',
  'encouraged', 'inspire', 'inspires', 'inspired', 'motivate', 'motivates',
  'motivated', 'challenge', 'challenges', 'challenged', 'push', 'pushes',
  'pushed', 'pull', 'pulls', 'pulled', 'chase', 'chases', 'chased', 'find',
  'finds', 'found', 'lose', 'loses', 'lost', 'leave', 'leaves', 'left',
  'follow', 'follows', 'followed', 'lead', 'leads', 'led', 'join', 'joins',
  'joined', 'visit', 'visits', 'visited', 'invite', 'invites', 'invited',
  'send', 'sends', 'sent', 'write', 'writes', 'wrote', 'read', 'reads', 'buy',
  'buys', 'bought', 'sell', 'sells', 'sold', 'pay', 'pays', 'paid', 'owe',
  'owes', 'owed', 'borrow', 'borrows', 'borrowed', 'lend', 'lends', 'lent',
  'show', 'shows', 'showed', 'tell', 'tells', 'told', 'ask', 'asks', 'asked',
  'answer', 'answers', 'answered', 'surprise', 'surprises', 'surprised',
  'kill', 'kills', 'killed', 'hit', 'hits', 'bite', 'bites', 'bit', 'begin',
  'begins', 'began', 'start', 'starts', 'started', 'stop', 'stops', 'stopped',
  'continue', 'continues', 'continued', 'try', 'tries', 'tried', 'want',
  'wants', 'wanted', 'wish', 'wishes', 'wished', 'hope', 'hopes', 'hoped',
  'choose', 'chooses', 'chose', 'decide', 'decides', 'decided', 'plan', 'plans',
  'planned', 'prepare', 'prepares', 'prepared', 'wait', 'waits', 'waited',
  'listen', 'listens', 'listened', 'watch', 'watches', 'watched', 'hear',
  'hears', 'heard', 'smile', 'smiles', 'smiled', 'laugh', 'laughs', 'laughed',
  'cry', 'cries', 'cried', 'shout', 'shouts', 'shouted', 'whisper', 'whispers',
  'whispered', 'nod', 'nods', 'nodded', 'wave', 'waves', 'waved', 'shrug',
  'shrugs', 'shrugged', 'dance', 'dances', 'danced', 'sing', 'sings', 'sang',
  'cook', 'cooks', 'cooked', 'eat', 'eats', 'ate', 'drink', 'drinks', 'drank',
  'sleep', 'sleeps', 'slept', 'sit', 'sits', 'sat', 'stand', 'stands', 'stood',
  'walk', 'walks', 'walked', 'run', 'runs', 'ran', 'drive', 'drives', 'drove',
  'travel', 'travels', 'travelled', 'traveled',
  // Adverbs, conjunctions, prepositions, determiners and pronouns.
  'not', 'no', 'often', 'always', 'never', 'sometimes', 'usually', 'rarely',
  'seldom', 'already', 'still', 'just', 'also', 'too', 'only', 'even', 'really',
  'truly', 'deeply', 'greatly', 'well', 'badly', 'together', 'again', 'once',
  'twice', 'soon', 'later', 'now', 'then', 'here', 'there', 'back', 'away',
  'apart', 'constantly', 'regularly', 'frequently', 'occasionally', 'politely',
  'openly', 'mutually', 'fully', 'completely', 'totally', 'either', 'neither',
  'otherwise', 'instead', 'much', 'very', 'quite', 'rather', 'almost', 'nearly',
  'ever', 'the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'your',
  'his', 'her', 'our', 'their', 'its', 'in', 'at', 'on', 'with', 'to', 'for',
  'from', 'by', 'about', 'of', 'into', 'onto', 'over', 'under', 'between',
  'among', 'through', 'during', 'before', 'after', 'and', 'or', 'but', 'nor',
  'yet', 'than', 'as', 'if', 'when', 'while', 'because', 'although', 'though',
  'whether', 'who', 'whom', 'whose', 'which', 'what', 'some', 'any', 'many',
  'few', 'several', 'both', 'each', 'all', 'every',
]);

function reciprocalPossessiveFollows(apostrophe: string | undefined, nextWord: string | undefined): boolean {
  if (apostrophe) return true;
  if (!nextWord) return false;
  if (/ly$/i.test(nextWord)) return false;
  return !RECIPROCAL_NON_POSSESSIVE_NEXT.has(nextWord.toLowerCase());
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
  if (
    past &&
    (baseFromIrregular(lower) ||
      /(?:ed|ew|ought|elt|ade|ook|ave|ote|ent|egan|aw)$/.test(lower))
  ) {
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
      id: 'PREP-AT-HOME-001',
      pattern: /\bin\s+home\b(?=\s*(?:[.,;:!?]|$|\b(?:now|today|tonight|alone|together|with)\b))/gi,
      replace: (m) => `${matchCase(m[0].split(/\s/)[0], 'at')} home`,
      category: 'PREP',
      rationale: 'The locative phrase is "at home", not "in home".',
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

/**
 * High-frequency Wave 1 families. These are deliberately surface-local and
 * guarded: each rule names one frame whose correction is deterministic, so the
 * edit can be auto-applied without guessing the writer's meaning.
 */
function addWaveOneCandidates(text: string, out: CorrectionCandidate[]): void {
  const simple: Array<{
    id: string;
    pattern: RegExp;
    replace: (match: RegExpExecArray) => string | null;
    category: string;
    rationale: string;
    confidence?: number;
  }> = [
    {
      id: 'ART-MASS-NEWS-001',
      pattern:
        /\b(a|an)\s+(?:(good|bad|great|important|sad|wonderful|terrible|exciting|surprising|interesting|breaking|latest|further|new|old|recent)\s+)?news\b(?=\s*(?:[.,;:!?]|$|\b(?:is|are|was|were|has|have|had|seems|seemed|sounds|sounded|looks|looked|comes|came|from|about|for|to|in|on|at|by|with|of|during|after|before|that|which|when|because)\b))/gi,
      replace: (m) => {
        const rest = m[0].replace(/^(a|an)\s+/i, '');
        return /^[A-Z]/.test(m[1]) ? rest.charAt(0).toUpperCase() + rest.slice(1) : rest;
      },
      category: 'ART',
      rationale: '"News" is uncountable and takes no indefinite article.',
    },
    {
      id: 'DET-FEW-LITTLE-COUNT-001',
      pattern: /\b(a|an)\s+little\s+([a-z]+)\b/gi,
      replace: (m) => {
        const noun = m[2].toLowerCase();
        if (!isPluralNoun(noun) || isMassNoun(noun) || MASS_LIKE_NOUNS.has(noun)) return null;
        return `${m[1]} few ${m[2]}`;
      },
      category: 'AGR',
      rationale: 'A plural count noun takes "a few", not "a little".',
    },
    {
      id: 'DET-FEWER-LESS-001',
      pattern: /\bfewer\s+([a-z]+)\b/gi,
      replace: (m) => {
        const noun = m[1].toLowerCase();
        if (!isMassNoun(noun) && !MASS_LIKE_NOUNS.has(noun)) return null;
        return `${matchCase(m[0].slice(0, 5), 'less')} ${m[1]}`;
      },
      category: 'AGR',
      rationale: 'An uncountable noun takes "less", not "fewer".',
    },
    {
      id: 'NUM-IRREGULAR-PLURAL-002',
      pattern:
        /\b(criterias|phenomenons|phenomenas|bacterias|analysises|crisises|thesises|hypothesises|datas|medias)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          criterias: 'criteria',
          phenomenons: 'phenomena',
          phenomenas: 'phenomena',
          bacterias: 'bacteria',
          analysises: 'analyses',
          crisises: 'crises',
          thesises: 'theses',
          hypothesises: 'hypotheses',
          datas: 'data',
          medias: 'media',
        };
        const target = map[m[1].toLowerCase()];
        return target ? matchCase(m[1], target) : null;
      },
      category: 'NUM',
      rationale: 'The plural of this Greek/Latin noun is irregular: "criteria", "bacteria", "analyses".',
    },
    {
      id: 'NUM-OVERREG-PLURAL-001',
      pattern: /\b(womans|sheeps|lifes|wifes|teeths|passer-bys)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          womans: 'women',
          sheeps: 'sheep',
          lifes: 'lives',
          wifes: 'wives',
          teeths: 'teeth',
          'passer-bys': 'passers-by',
        };
        const target = map[m[1].toLowerCase()];
        return target ? matchCase(m[1], target) : null;
      },
      category: 'NUM',
      rationale:
        'These nouns take irregular plurals: "women", "sheep", "lives", "wives", "teeth", "passers-by".',
    },
    {
      id: 'NUM-SCALE-SINGULAR-001',
      pattern:
        /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|\d+)\s+(hundreds|thousands|millions|billions|dozens|scores)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          hundreds: 'hundred',
          thousands: 'thousand',
          millions: 'million',
          billions: 'billion',
          dozens: 'dozen',
          scores: 'score',
        };
        const singular = map[m[2].toLowerCase()];
        return singular ? `${m[1]} ${singular}` : null;
      },
      category: 'NUM',
      rationale: 'A numeral takes the singular scale word: "two hundred people", "two dozen eggs".',
    },
    {
      id: 'NUM-COMPOUND-MODIFIER-SING-001',
      pattern:
        /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)-(years|months|weeks|days|hours|minutes|seconds|miles|meters|kilometres|kilometers)-old\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          years: 'year', months: 'month', weeks: 'week', days: 'day',
          hours: 'hour', minutes: 'minute', seconds: 'second',
          miles: 'mile', meters: 'meter', kilometres: 'kilometre', kilometers: 'kilometer',
        };
        const singular = map[m[2].toLowerCase()];
        return singular ? `${m[1]}-${singular}-old` : null;
      },
      category: 'NUM',
      rationale: 'Hyphenated age compounds take the singular unit: "a ten-year-old boy".',
    },
    {
      id: 'NUM-COMPOUND-MODIFIER-SING-001',
      pattern:
        /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)-(years|months|weeks|days|hours|minutes|seconds|miles|meters|kilometres|kilometers)\s+([a-z][a-z-]*(?:\s+[a-z]+)?)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          years: 'year', months: 'month', weeks: 'week', days: 'day',
          hours: 'hour', minutes: 'minute', seconds: 'second',
          miles: 'mile', meters: 'meter', kilometres: 'kilometre', kilometers: 'kilometer',
        };
        const singular = map[m[2].toLowerCase()];
        const following = m[3].toLowerCase();
        if (!singular || /^(?:ago|later|earlier|before|after|from|old)$/.test(following)) {
          return null;
        }
        return `${m[1]}-${singular} ${m[3]}`;
      },
      category: 'NUM',
      rationale: 'A hyphenated numeral-unit compound modifying a noun takes the singular unit: "a five-year plan".',
    },
    {
      id: 'PREP-DEPEND-ON-001',
      pattern: /\b(depend|depends|depended|depending)\s+in\b/gi,
      replace: (m) => `${m[1]} on`,
      category: 'PREP',
      rationale: '"Depend" selects the preposition "on".',
    },
    {
      id: 'PREP-FOND-OF-001',
      pattern: /\b(fond)\s+(with|in)\b/gi,
      replace: (m) => `${m[1]} of`,
      category: 'PREP',
      rationale: '"Fond" selects the preposition "of".',
    },
    {
      id: 'PREP-KEEN-ON-001',
      pattern: /\b(keen)\s+in\b/gi,
      replace: (m) => `${m[1]} on`,
      category: 'PREP',
      rationale: '"Keen" selects the preposition "on" before an activity or subject.',
    },
    {
      id: 'PREP-PROUD-OF-001',
      pattern: /\b(proud)\s+(for|on|with)\b/gi,
      replace: (m) => `${m[1]} of`,
      category: 'PREP',
      rationale: '"Proud" selects the preposition "of".',
    },
    {
      id: 'PREP-ASHAMED-OF-001',
      pattern: /\b(ashamed)\s+(for|with|on)\b/gi,
      replace: (m) => `${m[1]} of`,
      category: 'PREP',
      rationale: '"Ashamed" selects the preposition "of".',
    },
    {
      id: 'PREP-JEALOUS-OF-001',
      pattern: /\b(jealous)\s+(from|on|with)\b/gi,
      replace: (m) => `${m[1]} of`,
      category: 'PREP',
      rationale: '"Jealous" selects the preposition "of".',
    },
    {
      id: 'PREP-ANGRY-WITH-001',
      pattern: /\b(angry)\s+on\b/gi,
      replace: (m) => `${m[1]} with`,
      category: 'PREP',
      rationale: '"Angry" takes "with" (or "at"), not "on".',
    },
    {
      id: 'PREP-WORRIED-ABOUT-002',
      pattern: /\b(worried)\s+of\b/gi,
      replace: (m) => `${m[1]} about`,
      category: 'PREP',
      rationale: '"Worried" selects the preposition "about".',
    },
    {
      id: 'VAL-LISTEN-TO-001',
      pattern:
        /\b(listen|listens|listened|listening)\s+(music|songs?|the\s+(?:radio|teacher|speaker|lecture|podcast|audio|recording|news|story|stories|conversation|interview|presentation|speech|album|band|orchestra))\b/gi,
      replace: (m) => `${m[1]} to ${m[2]}`,
      category: 'PREP',
      rationale: '"Listen" is intransitive and takes "to" before its object.',
    },
    {
      id: 'VAL-WAIT-FOR-001',
      pattern: /\b(wait|waits|waited|waiting)\s+(me|him|her|us|them|you)\b/gi,
      replace: (m) => `${m[1]} for ${m[2]}`,
      category: 'PREP',
      rationale: '"Wait" takes "for" before the person or thing awaited.',
    },
    {
      id: 'VAL-REPLY-TO-001',
      pattern: /\b(reply|replies|replied|replying)\s+(me|him|her|us|them|you)\b/gi,
      replace: (m) => `${m[1]} to ${m[2]}`,
      category: 'PREP',
      rationale: '"Reply" takes "to" before its indirect object.',
    },
    {
      id: 'VAL-REACH-TRANSITIVE-001',
      pattern:
        /\b(reach|reaches|reached|reaching)\s+to\s+(the|a|an|my|your|his|her|our|their|this|that|these|those|several|many|some|any|no|each|every|one|two|three|four|five)\s+(station|airport|office|school|university|college|city|town|village|destination|venue|building|hospital|hotel|store|shop|market|park|museum|library|bank|factory|plant|campus|classroom|room|home|agreement|agreements|decision|decisions|conclusion|conclusions|compromise|compromises|consensus|solution|solutions|settlement|settlements|understanding|understandings|deal|deals|arrangement|arrangements|milestone|milestones|goal|goals|target|targets|level|levels|stage|stages|standard|standards|record|records|point|points|verdict|outcome|result|results)\b/gi,
      replace: (m) => `${m[1]} ${m[2]} ${m[3]}`,
      category: 'PREP',
      rationale: '"Reach" is transitive with a destination or abstract goal: "reached the station", "reached an agreement".',
    },
    {
      id: 'PREP-TIME-YEAR-001',
      pattern: /\b(on)\s+((?:1[0-9]|20)\d{2})\b/g,
      replace: (m) => `${m[1]} ${m[2]}`.replace(/^on/i, (word) => matchCase(word, 'in')),
      category: 'PREP',
      rationale: 'A calendar year takes "in", not "on".',
    },
    {
      id: 'PREP-TIME-MONTH-DAY-001',
      pattern:
        /\b(in)\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\b/gi,
      replace: (m) => `${matchCase(m[1], 'on')} ${m[2]} ${m[3]}`,
      category: 'PREP',
      rationale: 'A specific calendar date takes "on": "on January 5".',
    },
    {
      id: 'PUN-SEMICOLON-CONJUNCTION-001',
      pattern: /;\s*(but|and|or|so|yet|nor)\b/gi,
      replace: (m) => `, ${m[1]}`,
      category: 'PUN',
      rationale: 'A coordinating conjunction joins clauses with a comma, not a semicolon.',
    },
    {
      id: 'WORD-SUCCESS-ADJ-001',
      pattern:
        /\b(success)\s+(businessman|businesswoman|entrepreneur|manager|leader|student|writer|artist|athlete|business)\b/gi,
      replace: (m) => `${matchCase(m[1], 'successful')} ${m[2]}`,
      category: 'WORD',
      rationale: 'Before a person or enterprise noun, the adjective is "successful".',
    },
    {
      id: 'WORD-BEAUTY-ADJ-001',
      pattern: /\b(very|so|really|extremely|quite)\s+beauty\b/gi,
      replace: (m) => `${m[1]} beautiful`,
      category: 'WORD',
      rationale: 'An adjective modifier takes "beautiful", not the noun "beauty".',
    },
    {
      id: 'WORD-NOUN-FORM-EXT-001',
      pattern: /\b(the)\s+(difficult|important|strong)\s+of\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          difficult: 'difficulty',
          important: 'importance',
          strong: 'strength',
        };
        return `${m[1]} ${map[m[2].toLowerCase()]} of`;
      },
      category: 'WORD',
      rationale: 'A determiner before "of" takes the noun form: "the difficulty of".',
    },
    {
      id: 'WORD-NOUN-FORM-EXT-002',
      pattern:
        /\b(my|your|his|her|its|our|their)\s+responsible\b(?=\s*(?:is|was|seems|seemed|becomes|became|remains|remained)\b)/gi,
      replace: (m) => `${m[1]} responsibility`,
      category: 'WORD',
      rationale: 'A possessive determiner takes the noun "responsibility", not the adjective "responsible".',
    },
    {
      id: 'WORD-PARTICIPLE-ADJ-EXT-001',
      pattern:
        /\b(the|this|that|a|an)\s+(film|movie|book|story|lesson|lecture|class|game|match|show|play|concert|party|trip|journey|experience|news|result|situation|idea|plan|project|task|job|work|day|week|year)\s+(is|was|seems|seemed|looks|looked|sounds|sounded)\s+(bored|interested|excited|confused|satisfied|surprised|amazed|annoyed|tired|worried|frightened|disappointed|pleased)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          bored: 'boring',
          interested: 'interesting',
          excited: 'exciting',
          confused: 'confusing',
          satisfied: 'satisfying',
          surprised: 'surprising',
          amazed: 'amazing',
          annoyed: 'annoying',
          tired: 'tiring',
          worried: 'worrying',
          frightened: 'frightening',
          disappointed: 'disappointing',
          pleased: 'pleasing',
        };
        return `${m[1]} ${m[2]} ${m[3]} ${map[m[4].toLowerCase()]}`;
      },
      category: 'WORD',
      rationale: 'An inanimate subject takes the present participial adjective: "the film is boring".',
    },
    {
      id: 'WORD-PARTICIPLE-ADJ-EXT-002',
      pattern:
        /\b(i|you|we|they|he|she)\s+(am|is|are|was|were)\s+(interesting|exciting|confusing|satisfying|surprising|amazing|annoying|tiring|worrying|frightening|disappointing|pleasing)\s+(in|by|with|about|at|to)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          interesting: 'interested',
          exciting: 'excited',
          confusing: 'confused',
          satisfying: 'satisfied',
          surprising: 'surprised',
          amazing: 'amazed',
          annoying: 'annoyed',
          tiring: 'tired',
          worrying: 'worried',
          frightening: 'frightened',
          disappointing: 'disappointed',
          pleasing: 'pleased',
        };
        return `${m[1]} ${m[2]} ${map[m[3].toLowerCase()]} ${m[4]}`;
      },
      category: 'WORD',
      rationale: 'A person experiencing a state takes the past participial adjective: "interested in".',
    },
    {
      id: 'WORD-ECONOMIC-NOUN-001',
      pattern: /\bthe\s+economic\s+(is|was|has|grows|grew)\b/gi,
      replace: (m) => `${matchCase(m[0].slice(0, 3), 'the')} economy ${m[1]}`,
      category: 'WORD',
      rationale: 'The noun is "economy"; "economic" is the adjective.',
    },
    {
      id: 'WORD-COMPOUND-ADJ-001',
      pattern: /\b(science|medicine|logic|politics|economy)\s+(method|student|conclusion|situation|growth)\b/gi,
      replace: (m) => {
        const map: Record<string, [string, string]> = {
          'science method': ['scientific', 'method'],
          'medicine student': ['medical', 'student'],
          'logic conclusion': ['logical', 'conclusion'],
          'politics situation': ['political', 'situation'],
          'economy growth': ['economic', 'growth'],
        };
        const pair = map[`${m[1].toLowerCase()} ${m[2].toLowerCase()}`];
        if (!pair) return null;
        return `${matchCase(m[1], pair[0])} ${pair[1]}`;
      },
      category: 'WORD',
      rationale: 'The attributive form of this noun is an adjective: "scientific method".',
    },
    {
      id: 'PRON-POSS-APOSTROPHE-001',
      pattern: /\b(mine|her|your|our|their|his)'s\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          mine: 'mine',
          her: 'hers',
          your: 'yours',
          our: 'ours',
          their: 'theirs',
          his: 'his',
        };
        const target = map[m[1].toLowerCase()];
        return target ? matchCase(m[1], target) : null;
      },
      category: 'PRON',
      rationale: 'A possessive pronoun does not take an apostrophe-s.',
    },
    {
      id: 'PRON-DOUBLE-POSS-001',
      pattern:
        /\b((?:a|an|another|any|some|each|every|no|that|this|these|those|\d+)\s+(?:[a-z]+\s+)?(?:friend|friends|cousin|cousins|colleague|colleagues|brother|brothers|sister|sisters|relative|relatives|neighbour|neighbours|neighbor|neighbors|classmate|classmates|roommate|roommates|coworker|coworkers|acquaintance|acquaintances|partner|partners|student|students|client|clients))\s+of\s+(me|him|her|us|them|you)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          me: 'mine',
          him: 'his',
          her: 'hers',
          us: 'ours',
          them: 'theirs',
          you: 'yours',
        };
        const target = map[m[2].toLowerCase()];
        return target ? `${m[1]} of ${matchCase(m[2], target)}` : null;
      },
      category: 'PRON',
      rationale:
        'A double possessive requires the possessive pronoun: "a friend of mine", "a cousin of hers".',
    },
    {
      id: 'PRON-RECIPROCAL-001',
      // The lookahead captures a following word without consuming it, so the
      // possessive decision can be made from context: "each others books" and
      // "each others' books" both become "each other's books", while "They
      // help each others often" becomes "They help each other often".
      pattern:
        /\b(each\s+others|one\s+anothers)(['’])?(?=\s+([A-Za-z]+)\b|\s*$|\s*[,.;:!?])/gi,
      replace: (m) => {
        const lower = m[1].toLowerCase();
        const base = lower.startsWith('each') ? 'each other' : 'one another';
        if (!reciprocalPossessiveFollows(m[2], m[3])) return matchCase(m[1], base);
        const apostrophe = m[2] ?? "'";
        return matchCase(m[1], `${base}${apostrophe}s`);
      },
      category: 'PRON',
      rationale:
        'The reciprocal pronoun is "each other" or "one another": uninflected as an object, possessive with -\'s ("each other\'s").',
    },
    {
      id: 'PRON-CASE-LET-002',
      pattern: /\b(let|lets)\s+(she|he|they|we)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          she: 'her',
          he: 'him',
          they: 'them',
          we: 'us',
        };
        const target = map[m[2].toLowerCase()];
        return target ? `${m[1]} ${matchCase(m[2], target)}` : null;
      },
      category: 'PRON',
      rationale:
        'Imperative or causative "let" takes the objective pronoun: "let her", "let him".',
    },
    {
      id: 'BC-POSSESSIVE-ITS-001',
      pattern:
        /\b(it's)\s+(tail|head|body|name|color|colour|size|shape|purpose|role|function|value|price|cost|owner|author|title|content|result|effect|impact|structure|design|surface|edge|door|wheels|engine|battery|screen|key|handle|lid|cover|pages|legs|arms|eyes|ears|nose|mouth|fur|wings|roots|leaves|branches)\b/gi,
      replace: (m) => `${matchCase(m[1], 'its')} ${m[2]}`,
      category: 'PRON',
      rationale: 'The possessive determiner is "its"; "it\'s" means "it is".',
    },
    {
      id: 'PRON-REFLEXIVE-OURSELF-001',
      pattern: /\bourself\b/gi,
      replace: (m) => matchCase(m[0], 'ourselves'),
      category: 'PRON',
      rationale: 'The first-person plural reflexive is "ourselves".',
    },
    {
      id: 'WORD-ORDER-FREQ-BE-001',
      pattern:
        /\b(i|you|he|she|it|we|they)\s+(always|usually|often|sometimes|never|rarely|seldom|frequently|generally|normally)\s+(am|is|are|was|were)\b/gi,
      replace: (m) => `${m[1]} ${m[3]} ${m[2]}`,
      category: 'ADV',
      rationale: 'A frequency adverb follows the copula: "He is always late".',
    },
    {
      id: 'WORD-ORDER-VERY-WELL-001',
      pattern: /\b(speak|speaks|spoke|spoken|speaking)\s+very\s+well\s+([A-Z][a-z]+)\b/g,
      replace: (m) => `${m[1]} very good ${m[2]}`,
      category: 'ADV',
      rationale: 'Before a language noun, use the adjective phrase "very good": "very good English".',
    },
    {
      id: 'WORD-ORDER-VERY-MUCH-OBJ-001',
      pattern:
        /\b(like|likes|liked|love|loves|loved|enjoy|enjoys|enjoyed|prefer|prefers|preferred)\s+very\s+much\s+(this|that|these|those|the|my|your|his|her|our|their)\s+([a-z]+)\b/gi,
      replace: (m) => `${m[1]} ${m[2]} ${m[3]} very much`,
      category: 'ADV',
      rationale: 'The object follows the verb; "very much" follows the object.',
    },
    {
      id: 'WORD-ORDER-ENOUGH-002',
      pattern: /\b(is|am|are|was|were|seems|seemed|looks|looked|becomes|became)\s+enough\s+([a-z]+)\b/gi,
      replace: (m) => {
        const adjective = m[2].toLowerCase();
        if (!ENOUGH_ADJECTIVE_SUFFIX.test(adjective) && !ENOUGH_SHORT_ADJECTIVES.has(adjective)) {
          return null;
        }
        return `${m[1]} ${m[2]} enough`;
      },
      category: 'ADV',
      rationale: 'The adjective precedes "enough": "old enough".',
    },
    {
      id: 'WORD-ORDER-TOO-ENOUGH-001',
      pattern: /\btoo\s+([a-z]+)\s+enough\b/gi,
      replace: (m) => `${matchCase(m[0].slice(0, 3), 'too')} ${m[1]}`,
      category: 'ADV',
      rationale: '"Too" and "enough" are not used together in this frame: "too old".',
    },
    {
      id: 'WORD-ORDER-NOT-ENOUGH-001',
      pattern: /\bnot\s+enough\s+([a-z]+)\b(?=\s*(?:[.,;:!?]|$|to\b|for\b))/gi,
      replace: (m) => {
        const adjective = m[1].toLowerCase();
        if (!ENOUGH_ADJECTIVE_SUFFIX.test(adjective) && !ENOUGH_SHORT_ADJECTIVES.has(adjective)) {
          return null;
        }
        return `${matchCase(m[0].slice(0, 3), 'not')} ${m[1]} enough`;
      },
      category: 'ADV',
      rationale: 'The adjective precedes "enough": "not tall enough".',
    },
    {
      id: 'DET-AS-AS-001',
      pattern: /\bas\s+([a-z]+)\s+than\b/gi,
      replace: (m) => `${matchCase(m[0].slice(0, 2), 'as')} ${m[1]} as`,
      category: 'AGR',
      rationale: 'The equative frame is "as ... as", not "as ... than".',
    },
    {
      id: 'DET-PREFER-TO-001',
      pattern: /\b(prefer|prefers|preferred|preferring)\s+([a-z]+)\s+than\s+([a-z]+)\b/gi,
      replace: (m) => `${m[1]} ${m[2]} to ${m[3]}`,
      category: 'PREP',
      rationale: '"Prefer" selects "to", not "than".',
    },
    {
      id: 'DET-SAME-AS-001',
      pattern: /\b(same)\s+like\b/gi,
      replace: (m) => `${m[1]} as`,
      category: 'PREP',
      rationale: 'The fixed frame is "the same as".',
    },
    {
      id: 'DET-THE-MORE-001',
      pattern: /\bthe\s+more\s+([^,.;!?]{1,50}),\s*more\b/gi,
      replace: (m) =>
        `${matchCase(m[0].slice(0, 3), 'the')} more ${m[1]}, the more`,
      category: 'AGR',
      rationale: 'A comparative correlative pairs "the more ... the more ...".',
    },
    {
      id: 'DET-SO-THAT-001',
      pattern: /\bsuch\s+([a-z]+)\s+that\b/gi,
      replace: (m) => `${matchCase(m[0].slice(0, 4), 'so')} ${m[1]} that`,
      category: 'AGR',
      rationale: 'An adjective before "that" takes "so": "so tall that".',
    },
    {
      id: 'DET-SO-ADJ-THAT-001',
      pattern: /\btoo\s+([a-z]+)\s+that\b/gi,
      replace: (m) => `${matchCase(m[0].slice(0, 3), 'so')} ${m[1]} that`,
      category: 'AGR',
      rationale: 'The result frame is "so ... that", not "too ... that".',
    },
    {
      id: 'DET-HOW-WHAT-001',
      pattern: /\bhow\s+([a-z]+)\s+(day|night|morning|evening|view|idea|story|person|place|thing|meal|trip|experience)\b!/gi,
      replace: (m) => `What a ${m[1]} ${m[2]}!`,
      category: 'AGR',
      rationale: 'An exclamation with an adjective and noun takes "What a ...!".',
    },
    {
      id: 'SYN-PARALLEL-GERUND-001',
      pattern: /\b([a-z]+ing),\s*([a-z]+ing),\s*and\s+to\s+([a-z]+)\b/gi,
      replace: (m) => `${m[1]}, ${m[2]}, and ${toGerund(m[3].toLowerCase())}`,
      category: 'SYN',
      rationale: 'List members share a grammatical form; the gerund list takes another gerund.',
    },
    {
      id: 'AGR-OR-NEAREST-001',
      pattern:
        /\b(either|neither)\s+((?:the\s+)?[a-z]+s)\s+or\s+((?:the\s+)?[a-z]+)\s+(are|were|have|do)\b/gi,
      replace: (m) => {
        const firstNoun = m[2].replace(/^the\s+/i, '').toLowerCase();
        const secondNoun = m[3].replace(/^the\s+/i, '').toLowerCase();
        if (!isPluralNoun(firstNoun) || !isSingularCountCandidate(secondNoun)) return null;
        const map: Record<string, string> = {
          are: 'is',
          were: 'was',
          have: 'has',
          do: 'does',
        };
        return `${m[1]} ${m[2]} or ${m[3]} ${map[m[4].toLowerCase()]}`;
      },
      category: 'AGR',
      rationale: 'With "either ... or", the verb agrees with the nearer subject.',
    },
    {
      id: 'AGR-MEASURE-AND-HALF-001',
      pattern:
        /\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+and\s+a\s+half\s+(hours|days|weeks|months|years|miles|kilograms|pounds|dollars)\s+(are|were)\b/gi,
      replace: (m) => `${m[1]} and a half ${m[2]} ${m[3].toLowerCase() === 'are' ? 'is' : 'was'}`,
      category: 'AGR',
      rationale: 'A measured amount is treated as a single quantity: "one and a half hours is".',
    },
    {
      id: 'SPELL-TYPO-EXT-001',
      pattern: /\b(Wich|becuase|embarassed|recomend|threshhold|Useing)\b/gi,
      replace: (m) => {
        const map: Record<string, string> = {
          wich: 'which',
          becuase: 'because',
          embarassed: 'embarrassed',
          recomend: 'recommend',
          threshhold: 'threshold',
          useing: 'using',
        };
        const target = map[m[1].toLowerCase()];
        return target ? matchCase(m[1], target) : null;
      },
      category: 'SPELL',
      rationale: 'This frequent misspelling has one standard spelling.',
    },
    {
      id: 'WORD-THAN-THEN-002',
      pattern: /\b(is|was|were|are|seems|seemed|becomes|became|looks|looked)\s+than\b/gi,
      replace: (m) => `${m[1]} then`,
      category: 'WORD',
      rationale: 'The time/result adverb is "then"; "than" marks a comparison.',
    },
    {
      id: 'WORD-ADVICE-ADVISE-001',
      pattern: /\b(please|kindly|I|we|they|you)\s+advice\s+(me|him|her|us|them|you)\b/gi,
      replace: (m) => `${m[1]} advise ${m[2]}`,
      category: 'WORD',
      rationale: 'The verb is "advise"; "advice" is the noun.',
    },
    {
      id: 'WORD-QUITE-QUIET-001',
      pattern: /\b(be|is|are|was|were|stay|keep|seems|seemed|looks|looked)\s+quite(?=\s*(?:[.,;:!?]|$))/gi,
      replace: (m) => `${m[1]} quiet`,
      category: 'WORD',
      rationale: 'The adjective is "quiet"; "quite" is an intensifier.',
    },
    {
      id: 'WORD-WEATHER-WHETHER-002',
      pattern: /\b(the|this|that|a|an|its|our|your|their|his|her)\s+whether\b/gi,
      replace: (m) => `${m[1]} weather`,
      category: 'WORD',
      rationale: 'The noun is "weather"; "whether" introduces a clause.',
    },
    {
      id: 'WORD-YOUR-YOURE-001',
      pattern: /\bYour\s+welcome(?=\s*(?:[.,;:!?]|$))/g,
      replace: () => "You're welcome",
      category: 'WORD',
      rationale: 'The greeting is "You\'re welcome" (you are welcome).',
    },
    {
      id: 'WORD-YOUR-YOURE-002',
      pattern:
        /\bYou're\s+(book|books|car|cars|house|home|office|report|reports|paper|papers|computer|phone|key|bag|coat|opinion|idea|work|name|friend|teacher|student|class|team|project|plan|result|results)\b/gi,
      replace: (m) => `${matchCase(m[0].slice(0, 5), 'your')} ${m[1]}`,
      category: 'WORD',
      rationale: 'Before a noun, the possessive determiner is "your", not "you\'re".',
    },
    {
      id: 'WORD-PAST-PASSED-001',
      pattern: /\b(I|you|he|she|we|they)\s+past\s+(the|a|an|my|your|his|her|our|their)\b/gi,
      replace: (m) => `${m[1]} passed ${m[2]}`,
      category: 'WORD',
      rationale: 'The verb is "passed"; "past" is a preposition, noun or adjective.',
    },
    {
      id: 'WORD-PEACE-PIECE-001',
      pattern:
        /\b(the|a|an)\s+peace\s+of\s+(cake|paper|advice|information|news|music|art|furniture|equipment|land|work|evidence|research)\b/gi,
      replace: (m) => `${m[1]} piece of ${m[2]}`,
      category: 'WORD',
      rationale: 'A portion is "a piece of"; "peace" means calm.',
    },
    {
      id: 'WORD-PLAIN-PLANE-001',
      pattern: /\b(a|an|the|my|your|his|her|our|their)\s+plain\s+(ticket|tickets|flight|flights|trip|trips|journey|ride)\b/gi,
      replace: (m) => `${m[1]} plane ${m[2]}`,
      category: 'WORD',
      rationale: 'An aircraft is a "plane"; "plain" means simple or clear.',
    },
    {
      id: 'WORD-BREAK-BRAKE-001',
      pattern: /\b(the|a|an|my|your|his|her|our|their)\s+break\s+(is|was|are|were|failed|works|worked)\b/gi,
      replace: (m) => `${m[1]} brake ${m[2]}`,
      category: 'WORD',
      rationale: 'The stopping device is a "brake"; "break" means a pause or fracture.',
    },
    {
      id: 'WORD-BREATHE-BREATH-001',
      pattern: /\b(a|one)\s+deep\s+breathe\b/gi,
      replace: (m) => `${m[1]} deep breath`,
      category: 'WORD',
      rationale: 'The noun is "breath"; the verb is "breathe".',
    },
    {
      id: 'WORD-BREATHE-BREATH-002',
      pattern: /\b(please|just|don't|do not|to)\s+breath\b/gi,
      replace: (m) => `${m[1]} breathe`,
      category: 'WORD',
      rationale: 'The verb is "breathe"; the noun is "breath".',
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

  let match: RegExpExecArray | null;

  // "two brother's" -> "two brothers"; "two brother's books" -> "two brothers' books".
  const countPossessive = /\b(two|three|four|five|six|seven|eight|nine|ten|\d+)\s+([a-z]+)'s\b/gi;
  while ((match = countPossessive.exec(text)) !== null) {
    const noun = match[2].toLowerCase();
    if (!isSingularCountCandidate(noun)) continue;
    const plural = pluralizeNoun(noun);
    const after = text.slice(match.index + match[0].length);
    if (/^\s+[a-z]+\b/i.test(after) && !/^\s+(?:is|are|was|were|has|have|had|does|do|did|came|went|works|worked|lives|lived)\b/i.test(after)) {
      emit(
        out,
        text,
        'NUM-COUNT-POSSESSIVE-001',
        match.index,
        match.index + match[0].length,
        `${match[1]} ${plural}'`,
        0.98,
        'NUM',
        `A plural possessor takes the apostrophe after the plural: "${match[1]} ${plural}'".`
      );
    } else {
      emit(
        out,
        text,
        'NUM-COUNT-POSSESSIVE-001',
        match.index,
        match.index + match[0].length,
        `${match[1]} ${plural}`,
        0.98,
        'NUM',
        `A count noun after a cardinal is plural and takes no apostrophe: "${match[1]} ${plural}".`
      );
    }
  }

  // "The student's are here" -> "The students are here".
  const pluralPossessiveVerb =
    /\b(the|these|those|many|several|both|all)\s+([a-z]+)'s\s+(are|were|have|do|seem|appear|look|come|go|live|work)\b/gi;
  while ((match = pluralPossessiveVerb.exec(text)) !== null) {
    const noun = match[2].toLowerCase();
    if (!isSingularCountCandidate(noun)) continue;
    emit(
      out,
      text,
      'NUM-COUNT-POSSESSIVE-002',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${pluralizeNoun(noun)} ${match[3]}`,
      0.98,
      'NUM',
      `A plural subject takes no apostrophe: "${match[1]} ${pluralizeNoun(noun)}".`
    );
  }

  // "The students books are new" -> "The students' books are new".
  const missingPluralApostrophe =
    /\b(the|these|those|many|several|both|all|my|your|our|their)\s+([a-z]+s)\s+([a-z]+)\s+(are|were|is|was)\b/gi;
  while ((match = missingPluralApostrophe.exec(text)) !== null) {
    const owner = match[2].toLowerCase();
    const owned = match[3].toLowerCase();
    if (['who', 'whom', 'whose', 'which', 'that', 'where', 'when', 'what'].includes(owned)) continue;
    if (!isPluralNoun(owner) || SINGULAR_LOOKING_PLURALS.has(owner) || isMassNoun(owner)) continue;
    if (
      !isSingularCountCandidate(owned) &&
      !isPluralNoun(owned)
    ) {
      continue;
    }
    if (MASS_LIKE_NOUNS.has(owned) || isMassNoun(owned)) continue;
    if (
      [
        'sports', 'arts', 'humanities', 'economics', 'politics', 'mathematics',
        'physics', 'news', 'series', 'species', 'means', 'headquarters',
        'customs', 'clothes', 'goods', 'arms', 'savings', 'earnings',
        'surroundings', 'premises', 'belongings', 'congratulations', 'thanks',
        'sales',
      ].includes(owner)
    ) {
      continue;
    }
    emit(
      out,
      text,
      'BC-MISSING-APOSTROPHE-002',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]}' ${match[3]} ${match[4]}`,
      0.98,
      'PUN',
      `A plural possessor takes an apostrophe after the plural: "${match[2]}' ${match[3]}".`
    );
  }

  // "me and him went" -> "he and I went".
  const objectCoordinatedSubject =
    /\b(me|him|her|them|us)\s+and\s+(me|him|her|them|us)\b(?=\s+(?:[a-z]+ed|went|came|left|felt|saw|took|gave|made|found|knew|thought|told|became|showed|had|are|were|is|was|have|do|did|will|would|can|could|should|must)\b)/gi;
  while ((match = objectCoordinatedSubject.exec(text)) !== null) {
    const first = OBJECT_TO_SUBJECT_PRONOUN[match[1].toLowerCase()];
    const second = OBJECT_TO_SUBJECT_PRONOUN[match[2].toLowerCase()];
    if (!first || !second) continue;
    const firstText = matchCase(match[1], first);
    const secondText = matchCase(match[2], second);
    const replacement =
      first === 'I'
        ? `${matchCase(match[1], second)} and ${firstText}`
        : `${firstText} and ${secondText}`;
    emit(
      out,
      text,
      'AGR-PRON-SUBJECT-COORD-004',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'AGR',
      'A coordinated subject takes subject-case pronouns and puts "I" last.'
    );
  }

  // "Both she and him went" -> "Both she and he went"; "Either you or me must go" -> "Either you or I must go".
  const mixedCoordinatedSubject =
    /\b(both|either|neither)\s+(I|he|she|we|they|you)\s+(and|or|nor)\s+(me|him|her|us|them)\b/gi;
  while ((match = mixedCoordinatedSubject.exec(text)) !== null) {
    const subject = OBJECT_TO_SUBJECT_PRONOUN[match[4].toLowerCase()];
    if (!subject) continue;
    emit(
      out,
      text,
      'AGR-PRON-SUBJECT-COORD-005',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} ${match[3]} ${matchCase(match[4], subject)}`,
      0.98,
      'AGR',
      'Every member of a coordinated subject takes subject case.'
    );
  }

  // "I am able to swimming" -> "I am able to swim".
  const ableToGerund = /\b(able|unable)\s+to\s+([a-z]+ing)\b/gi;
  while ((match = ableToGerund.exec(text)) !== null) {
    const base = baseFromGerund(match[2]);
    if (!base) continue;
    emit(
      out,
      text,
      'TNS-ABLE-TO-GERUND-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} to ${base}`,
      0.98,
      'SYN',
      `The infinitival "to" takes the base verb "${base}", not the gerund "${match[2]}".`
    );
  }

  // "If I would know" -> "If I knew"; "If the management would communicate"
  // -> "If the management communicated".
  // Exclude "would have" before capturing the lexical base verb: "have" is an
  // auxiliary there ("If I would have more time" -> "If I had more time"), owned
  // by COND-IF-WOULD-HAVE-001 / COND-PAST-HYPO-001, not "If I haved".
  const IF_WOULD_SUBJECT =
    "(?:I|you|he|she|it|we|they|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\\s+[A-Za-z][A-Za-z'-]*(?:\\s+[A-Za-z][A-Za-z'-]*){0,3}|[A-Za-z][A-Za-z'-]*s|[A-Z][a-z]+)";
  const ifWouldBase = new RegExp(
    `\\bif\\s+(${IF_WOULD_SUBJECT})\\s+would\\s+(?!have\\b)([a-z]+)\\b`,
    'gi'
  );
  while ((match = ifWouldBase.exec(text)) !== null) {
    const subject = match[1];
    const base = match[2].toLowerCase();
    const verbInfo = presentVerbInfo(base);
    if (!verbInfo || verbInfo.agreement !== 'non-third-singular' || verbInfo.base !== base) {
      continue;
    }
    if (!BASE_VERBS.has(base) && nlp(base).verbs().length === 0) continue;
    const subjectLower = subject.toLowerCase();
    const isPronoun = ['i', 'you', 'he', 'she', 'it', 'we', 'they'].includes(
      subjectLower
    );
    // Accept a pronoun, a determiner-led noun phrase ("the management"),
    // a plural noun ("governments"), or a capitalized proper name ("Ali").
    const isDeterminerNp =
      /^(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\s+/i.test(
        subject
      );
    const isPluralNoun =
      /^[A-Za-z][A-Za-z'-]*s$/.test(subject) &&
      !/(?:ss|us|is)$/i.test(subject) &&
      ![
        'this', 'his', 'its', 'yes', 'perhaps', 'always', 'sometimes',
        'does', 'has', 'was',
      ].includes(subjectLower);
    const isProperName = /^[A-Z][a-z]+$/.test(subject);
    if (!isPronoun && !isDeterminerNp && !isPluralNoun && !isProperName) {
      continue;
    }
    // "be" is number-sensitive; only the pronoun branch has safe evidence
    // for choosing was/were. Noun-phrase subjects with "be" are left alone.
    if (base === 'be' && !isPronoun) continue;
    const past =
      base === 'be'
        ? ['i', 'he', 'she', 'it'].includes(subjectLower)
          ? 'was'
          : 'were'
        : matchCase(match[2], baseToPastTense(base));
    emit(
      out,
      text,
      'COND-IF-WOULD-BASE-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[0].split(/\s/)[0], 'if')} ${subject} ${past}`,
      0.98,
      'COND',
      'A hypothetical conditional protasis takes the past simple, not "would + base".'
    );
  }

  // "Unless you don't study" -> "Unless you study".
  const unlessDoubleNegative =
    /\bunless\s+(I|you|he|she|it|we|they)\s+(?:(do|does|did)\s+not|don't|doesn't|didn't)\s+([a-z]+)\b/gi;
  while ((match = unlessDoubleNegative.exec(text)) !== null) {
    const base = match[3].toLowerCase();
    if (!BASE_VERBS.has(base)) continue;
    const pronoun = match[1].toLowerCase();
    const present =
      ['he', 'she', 'it'].includes(pronoun) ? thirdPersonSingular(base) : base;
    emit(
      out,
      text,
      'COND-UNLESS-DOUBLE-NEG-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[0].slice(0, 6), 'unless')} ${match[1]} ${present}`,
      0.98,
      'COND',
      '"Unless" is already negative; the clause takes an affirmative verb.'
    );
  }

  // "If he studied, he would have passed" -> "If he had studied, he would have passed".
  const mixedConditional =
    /\bif\s+(I|you|he|she|it|we|they)\s+([a-z]+ed|went|came|saw|took|gave|made|found|knew|thought|told|left|felt|became|showed|had|was|were)\b([^,.;!?]{0,50}),\s*(I|you|he|she|it|we|they)\s+would\s+have\s+([a-z]+)\b/gi;
  while ((match = mixedConditional.exec(text)) !== null) {
    const past = match[2].toLowerCase();
    // "If he had studied" is already the past perfect; do not stack "had had".
    if (past === 'had') continue;
    const base = baseVerbFromPast(past);
    if (!base) continue;
    emit(
      out,
      text,
      'COND-MIXED-PAST-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[0].slice(0, 2), 'if')} ${match[1]} had ${baseToPastParticiple(base)}${match[3]}, ${match[4]} would have ${match[5]}`,
      0.98,
      'COND',
      'A past counterfactual uses "had + past participle" in the protasis.'
    );
  }

  // "When I arrived, he has left" -> "When I arrived, he had left".
  const whenPastPerfect =
    /\bwhen\s+(I|you|he|she|it|we|they)\s+([a-z]+ed|went|came|saw|took|gave|made|found|knew|thought|told|left|felt|became|showed|had|was|were)\b([^,.;!?]{0,50}),\s*(I|you|he|she|it|we|they)\s+has\s+([a-z]+)\b/gi;
  while ((match = whenPastPerfect.exec(text)) !== null) {
    emit(
      out,
      text,
      'TNS-PAST-PERFECT-WHEN-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[0].slice(0, 4), 'when')} ${match[1]} ${match[2]}${match[3]}, ${match[4]} had ${match[5]}`,
      0.98,
      'TNS',
      'An earlier event in a past-time when-clause takes the past perfect.'
    );
  }

  // "By next year, I will finished" -> "By next year, I will have finished".
  const futurePerfect =
    /\bby\s+(next\s+\w+|the\s+end\s+of\s+\w+|\d{4})\b,\s*(I|you|he|she|it|we|they)\s+will\s+([a-z]+ed|went|came|saw|took|gave|made|found|knew|thought|told|left|felt|became|showed|had|was|were)\b/gi;
  while ((match = futurePerfect.exec(text)) !== null) {
    const base = baseVerbFromPast(match[3].toLowerCase());
    if (!base) continue;
    emit(
      out,
      text,
      'TNS-FUTURE-PERFECT-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[0].slice(0, 2), 'by')} ${match[1]}, ${match[2]} will have ${baseToPastParticiple(base)}`,
      0.98,
      'TNS',
      'A deadline in the future takes the future perfect: "will have finished".'
    );
  }

  // "I am knowing" -> "I know"; "She is having a car" -> "She has a car".
  const stativeProgressive =
    /\b(i|you|we|they|he|she|it)\s+(am|is|are)\s+(knowing|believing|understanding|meaning|preferring|owning|belonging)\b/gi;
  while ((match = stativeProgressive.exec(text)) !== null) {
    const base = baseFromGerund(match[3]);
    if (!base) continue;
    const pronoun = match[1].toLowerCase();
    const present =
      ['he', 'she', 'it'].includes(pronoun) ? thirdPersonSingular(base) : base;
    emit(
      out,
      text,
      'TNS-STATIVE-PROGRESSIVE-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${present}`,
      0.98,
      'TNS',
      `The stative verb "${base}" takes the simple present, not the progressive.`
    );
  }

  // "I have been knowing him" -> "I have known him".
  const perfectStative =
    /\b(have|has|had)\s+been\s+(knowing|believing|understanding|meaning|preferring|owning|belonging)\b/gi;
  while ((match = perfectStative.exec(text)) !== null) {
    const base = baseFromGerund(match[2]);
    if (!base) continue;
    emit(
      out,
      text,
      'TNS-PRESENT-PERFECT-KNOW-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${baseToPastParticiple(base)}`,
      0.98,
      'TNS',
      `The perfect of the stative verb "${base}" takes its past participle.`
    );
  }

  // "He has been to Paris last year" -> "He went to Paris last year".
  const perfectWithDefinitePast =
    /\b(I|you|he|she|it|we|they)\s+(?:has|have)\s+been\s+to\s+([A-Z][a-z]+)\s+(last\s+\w+|yesterday|in\s+\d{4}|two\s+years\s+ago|\d+\s+years\s+ago)\b/gi;
  while ((match = perfectWithDefinitePast.exec(text)) !== null) {
    emit(
      out,
      text,
      'TNS-PAST-SIMPLE-DEFINITE-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} went to ${match[2]} ${match[3]}`,
      0.98,
      'TNS',
      'A definite past time takes the simple past, not the present perfect.'
    );
  }

  // Introductory conjunctive adverbs take a comma.
  const introAdverb =
    /^(However|Therefore|Moreover|Furthermore|Nevertheless|Nonetheless|Consequently|Accordingly|Meanwhile|Instead|Similarly|Likewise|Finally|First|Second|Third|In addition|As a result|For example|For instance|In contrast|In conclusion|On the other hand)\s+(?![,;:])(I|we|you|he|she|they|it|the|this|that|these|those|there|my|our|their|his|her|its|many|most|some|all|both|each|students|people|researchers|participants|authors|employees|workers|children)\b/gm;
  while ((match = introAdverb.exec(text)) !== null) {
    emit(
      out,
      text,
      'PUN-INTRO-ADVERB-COMMA-001',
      match.index,
      match.index + match[0].length,
      `${match[1]}, ${match[2]}`,
      0.98,
      'PUN',
      'An introductory conjunctive adverb is followed by a comma.'
    );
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

  // "each students received" -> "each student received";
  // "each teachers watch" -> "each teacher watches".
  const eachPlural = /\beach\s+([a-z]+s)\s+([a-z]+)\b/gi;
  while ((match = eachPlural.exec(text)) !== null) {
    const noun = match[1].toLowerCase();
    // "each others" is a mis-inflected reciprocal pronoun, owned by
    // PRON-RECIPROCAL-001; it is never "each" + the plural noun "others".
    if (noun === 'others') continue;
    if (!isCountPlural(noun) || SINGULAR_LOOKING_PLURALS.has(noun)) continue;
    const singularBase = singularizeNoun(noun);
    if (singularBase === noun) continue;
    const verb = match[2].toLowerCase();
    const info = presentVerbInfo(verb);
    if (info && info.agreement === 'non-third-singular' && isKnownWord(verb)) {
      // Present base after a singular distributive subject takes -s.
      const agreed = matchCase(match[2], agreeVerb(info.base, 'third-singular', 'third'));
      const replacement = `${matchCase(match[0].split(/\s/)[0], 'each')} ${matchCase(noun, singularBase)} ${agreed}`;
      emit(
        out,
        text,
        'DET-EACH-SINGULAR-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'AGR',
        `Distributive "each" takes a singular noun and singular verb: "${replacement}".`
      );
      continue;
    }
    const FINITE_NON_PRESENT =
      /\b(?:received|had|did|went|saw|wrote|read|made|gave|took|found|kept|left|felt|became|remained|appeared|looked|worked|studied|came|knew|thought|said|used|showed|suggested|required|needed|wanted|checked|completed|finished|started|began|ended|closed|opened|called|asked|answered|helped|played|watched|walked|cleaned|prepared|submitted|sent|brought|bought|paid|built|held|told|met|paid|led|grew|lost|won|spent|stood|sat|slept|spoke|wore|drove)\b/i;
    if (info?.agreement === 'third-singular' || baseFromIrregular(verb) || FINITE_NON_PRESENT.test(verb)) {
      const replacement = `${matchCase(match[0].split(/\s/)[0], 'each')} ${matchCase(noun, singularBase)} ${match[2]}`;
      emit(
        out,
        text,
        'DET-EACH-SINGULAR-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'AGR',
        `Distributive "each" takes a singular noun: "${replacement}".`
      );
    }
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

  // "if he will come tomorrow" -> "if he comes tomorrow";
  // "if educational institutions will introduce" -> "if educational
  // institutions introduce".
  const IF_WILL_SUBJECT =
    "(?:I|you|he|she|it|we|they|(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their)\\s+[A-Za-z][A-Za-z'-]*(?:\\s+[A-Za-z][A-Za-z'-]*){0,3}|(?:[A-Za-z][A-Za-z'-]*\\s+){0,3}[A-Za-z][A-Za-z'-]*(?:s|es|children|people|men|women|criteria|data))";
  const ifWill = new RegExp(
    `\\b(if)\\s+(${IF_WILL_SUBJECT})\\s+will\\s+([a-z]+)\\b`,
    'gi'
  );
  while ((match = ifWill.exec(text)) !== null) {
    const ifWordRaw = match[1];
    const subject = match[2].trim();
    const subjectLower = subject.toLowerCase();
    const base = match[3].toLowerCase();
    if (!BASE_VERBS.has(base) && base !== 'be' && nlp(base).verbs().length === 0) {
      continue;
    }
    if (/[,.;:!?]/.test(subject)) continue;
    const isPronoun = ['i', 'you', 'he', 'she', 'it', 'we', 'they'].includes(
      subjectLower
    );
    if (!isPronoun) {
      const tokens = subjectLower.split(/\s+/);
      if (tokens.length > 4) continue;
      if (
        tokens.some((token) =>
          [
            'will', 'would', 'can', 'could', 'may', 'might', 'must', 'should',
            'is', 'are', 'was', 'were', 'has', 'have', 'had', 'do', 'does', 'did',
          ].includes(token)
        )
      ) {
        continue;
      }
    }
    const rest = text.slice(match.index);
    const endMatch = /[.!?]/.exec(rest);
    const sentenceWindow = endMatch
      ? rest.slice(0, endMatch.index)
      : rest.slice(0, 160);
    const futureTime = /\b(tomorrow|next\s+\w+|soon|later|tonight)\b/i.test(
      sentenceWindow
    );
    const commaIndex = sentenceWindow.indexOf(',');
    const mainClause = commaIndex >= 0 ? sentenceWindow.slice(commaIndex + 1) : '';
    const mainModal =
      /\b(?:will|would|shall|should|can|could|may|might|must)\b/i.test(mainClause);
    if (!futureTime && !mainModal) continue;
    let present: string;
    if (isPronoun) {
      present =
        base === 'be'
          ? subjectLower === 'i'
            ? 'am'
            : ['he', 'she', 'it'].includes(subjectLower)
              ? 'is'
              : 'are'
          : ['he', 'she', 'it'].includes(subjectLower)
            ? thirdPersonSingular(base)
            : base;
    } else {
      const head = subjectLower.split(/\s+/).pop() ?? '';
      const pluralSubject = isPluralNoun(head);
      present =
        base === 'be'
          ? pluralSubject
            ? 'are'
            : 'is'
          : pluralSubject
            ? base
            : thirdPersonSingular(base);
    }
    const ifWord = matchCase(ifWordRaw, 'if');
    const subjectText = subjectLower === 'i' ? 'I' : subject;
    const replacement = `${ifWord} ${subjectText} ${present}`;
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

/**
 * Gerunds that are also common lexical nouns. Converting them to an infinitive
 * after a verb is safe only when an overt object follows ("managed writing the
 * report" -> "managed to write the report"); a bare "manages accounting" is
 * grammatical and must be left alone.
 */
const GERUND_NOUN_READINGS: ReadonlySet<string> = new Set([
  'accounting', 'advertising', 'baking', 'banking', 'bowling', 'boxing',
  'building', 'camping', 'clothing', 'climbing', 'computing', 'cooking',
  'cycling', 'dancing', 'diving', 'drawing', 'drinking', 'driving', 'eating',
  'engineering', 'fishing', 'flying', 'funding', 'gaming', 'gardening',
  'hiking', 'housing', 'jogging', 'knitting', 'learning', 'lighting',
  'marketing', 'meaning', 'meeting', 'missing', 'morning', 'opening',
  'painting', 'planning', 'playing', 'processing', 'programming', 'reading',
  'reasoning', 'riding', 'rowing', 'running', 'sailing', 'savings', 'seeing',
  'shopping', 'singing', 'skating', 'skiing', 'sleeping', 'smoking',
  'speaking', 'spelling', 'studying', 'surfing', 'swimming', 'talking',
  'teaching', 'training', 'traveling', 'travelling', 'understanding',
  'walking', 'watching', 'wedding', 'willing', 'working', 'writing',
]);

/** True when an object-like phrase immediately follows the gerund. */
function hasGerundObject(text: string, end: number): boolean {
  return /^\s+(?:the|a|an|this|that|these|those|my|your|his|her|its|our|their|some|any|every|each|no|all|both|several|many|few|\d+|me|you|him|her|it|us|them)\b/i.test(
    text.slice(end)
  );
}

function addWaveTwoValencyCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "managed completing" / "refused answering" / "decided changing":
  // verbs that select a to-infinitive take "to + base", not a gerund.
  const toInfinitiveVerbs =
    /\b(manage|manages|managed|decide|decides|decided|refuse|refuses|refused|promise|promises|promised|offer|offers|offered|hope|hopes|hoped|plan|plans|planned|expect|expects|expected|intend|intends|intended|fail|fails|failed|pretend|pretends|pretended|claim|claims|claimed|tend|tends|tended|hesitate|hesitates|hesitated|struggle|struggles|struggled|agree|agrees|agreed|prepare|prepares|prepared|arrange|arranges|arranged|afford|affords|afforded|deserve|deserves|deserved)\s+([a-z]+ing)\b/gi;
  while ((match = toInfinitiveVerbs.exec(text)) !== null) {
    const verb = match[1];
    const gerund = match[2].toLowerCase();
    const base = baseFromGerund(gerund);
    if (!base || base === gerund) continue;
    if (
      GERUND_NOUN_READINGS.has(gerund) &&
      !hasGerundObject(text, match.index + match[0].length)
    ) {
      continue;
    }
    emit(
      out,
      text,
      'VAL-TO-INF-GERUND-001',
      match.index,
      match.index + match[0].length,
      `${verb} to ${base}`,
      0.98,
      'SYN',
      `"${verb}" takes a to-infinitive complement, not the gerund "${gerund}".`
    );
  }

  // Passive "be allowed/permitted replacing" -> "be allowed/permitted to
  // replace". Active "allow/permit + gerund" is grammatical ("The library
  // allows borrowing up to five books"), so only the passive frame is changed.
  const passiveAllowGerund =
    /\b((?:am|is|are|was|were|be|been|being)\s+(?:not\s+)?(?:allowed|permitted))\s+([a-z]+ing)\b/gi;
  while ((match = passiveAllowGerund.exec(text)) !== null) {
    const gerund = match[2].toLowerCase();
    const base = baseFromGerund(gerund);
    if (!base || base === gerund) continue;
    if (
      GERUND_NOUN_READINGS.has(gerund) &&
      !hasGerundObject(text, match.index + match[0].length)
    ) {
      continue;
    }
    emit(
      out,
      text,
      'VAL-TO-INF-GERUND-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} to ${base}`,
      0.98,
      'SYN',
      `The passive frame "${match[1]}" takes a to-infinitive complement, not the gerund "${gerund}".`
    );
  }

  // "find it difficult concentrating" -> "find it difficult to concentrate".
  // The extraposed object + adjective frame selects a to-infinitive, not a
  // gerund. The overt "it" keeps this distinct from noun readings of -ing.
  const adjectiveGerund =
    /\b(find|finds|found|consider|considers|considered|think|thinks|thought|make|makes|made)\s+it\s+(?:(?:very|really|quite|so|too|rather|extremely|particularly|especially)\s+)?(difficult|hard|easy|impossible|important|necessary|useful|helpful|possible|essential)\s+([a-z]+ing)\b/gi;
  while ((match = adjectiveGerund.exec(text)) !== null) {
    const gerund = match[3].toLowerCase();
    const base = baseFromGerund(gerund);
    if (!base || base === gerund) continue;
    const prefix = match[0].slice(0, match[0].length - match[3].length);
    emit(
      out,
      text,
      'VAL-TO-INF-GERUND-001',
      match.index,
      match.index + match[0].length,
      `${prefix}to ${base}`,
      0.98,
      'SYN',
      `The adjective "${match[2]}" in the "it + adjective" frame takes a to-infinitive, not the gerund "${gerund}".`
    );
  }

  // "encouraged them not giving up" -> "encouraged them not to give up".
  // Only object-taking verbs listed here; perception and causative verbs
  // (see/hear/watch/make/let/have) keep their bare or gerund complements.
  const objectInfinitiveVerbs =
    /\b(encourage|encourages|encouraged|urge|urges|urged|persuade|persuades|persuaded|advise|advises|advised|remind|reminds|reminded|tell|tells|told|ask|asks|asked|want|wants|wanted|expect|expects|expected|allow|allows|allowed|permit|permits|permitted|force|forces|forced|invite|invites|invited|convince|convinces|convinced|instruct|instructs|instructed|order|orders|ordered|warn|warns|warned)\s+(me|you|him|her|us|them|everyone|everybody|(?:the|these|those|my|our|his|her|their)\s+[a-z]+)\s+(not\s+)?(to\s+)?([a-z]+ing)\b/gi;
  while ((match = objectInfinitiveVerbs.exec(text)) !== null) {
    const verb = match[1];
    const object = match[2];
    const negator = match[3] ?? '';
    const gerund = match[5].toLowerCase();
    const base = baseFromGerund(gerund);
    if (!base || base === gerund) continue;
    // The verb already has an overt object ("urged us ..."), so the -ing
    // form cannot be a noun object like "accounting"; no lexicalised-gerund
    // guard is needed here.
    emit(
      out,
      text,
      'VAL-OBJ-TO-INF-001',
      match.index,
      match.index + match[0].length,
      `${verb} ${object} ${negator}to ${base}`,
      0.98,
      'SYN',
      `"${verb}" takes an object + to-infinitive, not the gerund "${gerund}".`
    );
  }

  // "too busy to attending" -> "too busy to attend".
  const tooToGerund = /\btoo\s+([a-z]+)\s+to\s+([a-z]+ing)\b/gi;
  while ((match = tooToGerund.exec(text)) !== null) {
    const adjective = match[1].toLowerCase();
    const gerund = match[2].toLowerCase();
    const isAdjective =
      ENOUGH_SHORT_ADJECTIVES.has(adjective) || ENOUGH_ADJECTIVE_SUFFIX.test(adjective);
    if (!isAdjective) continue;
    const base = baseFromGerund(gerund);
    if (!base || base === gerund) continue;
    if (
      GERUND_NOUN_READINGS.has(gerund) &&
      !hasGerundObject(text, match.index + match[0].length)
    ) {
      continue;
    }
    emit(
      out,
      text,
      'VAL-TOO-TO-INF-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[0], 'too')} ${match[1]} to ${base}`,
      0.98,
      'SYN',
      `"too ${match[1]} to" takes a to-infinitive, not the gerund "${gerund}".`
    );
  }

  // "without informing nobody" -> "without informing anybody".
  const withoutNegative =
    /\b(without)\s+([a-z]+ing)\s+(nobody|nothing|nowhere|no\s+one)\b/gi;
  const POSITIVE_NEGATIVE: Record<string, string> = {
    nobody: 'anybody',
    nothing: 'anything',
    nowhere: 'anywhere',
    'no one': 'anyone',
  };
  while ((match = withoutNegative.exec(text)) !== null) {
    const negative = match[3].toLowerCase().replace(/\s+/g, ' ');
    const positive = POSITIVE_NEGATIVE[negative];
    if (!positive) continue;
    emit(
      out,
      text,
      'DET-DOUBLE-NEG-WITHOUT-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} ${positive}`,
      0.98,
      'SYN',
      `"Without" already negates the clause; use "${positive}", not "${match[3]}".`
    );
  }
}

function addVerbPatternCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "made me to rewrite" / "let him to leave" / "let's to go" -> bare infinitive.
  const causativeTo =
    /\b(?:(made|let|make|makes|lets)\s+(me|him|her|us|them|you|it|(?:the\s+)?(?:students?|workers?|employees?|children|people|participants?|researchers?|authors?|members?|team|staff))|(let['’]s))\s+to\s+([a-z]+)\b/gi;
  while ((match = causativeTo.exec(text)) !== null) {
    const verb = match[4].toLowerCase();
    if (!BASE_VERBS.has(verb)) continue;
    const replacement = match[3]
      ? `${match[3]} ${match[4]}`
      : `${match[1]} ${match[2]} ${match[4]}`;
    emit(
      out,
      text,
      'VAL-CAUSATIVE-BARE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `The causative "${match[3] ?? match[1]}" takes a bare infinitive, not "to ${match[4]}".`
    );
  }

  // "made him rewriting" / "helped her to finishing" -> bare infinitive.
  const causativeGerund =
    /\b(let|lets|made|make|makes|help|helps|helped)\s+(me|him|her|us|them|you|it|(?:the\s+)?(?:students?|workers?|employees?|children|people|participants?|researchers?|authors?|members?|team|staff))\s+(?:to\s+)?([a-z]+ing)\b/gi;
  while ((match = causativeGerund.exec(text)) !== null) {
    const base = baseFromGerund(match[3]);
    if (!base || !BASE_VERBS.has(base)) continue;
    const replacement = `${match[1]} ${match[2]} ${base}`;
    emit(
      out,
      text,
      'VAL-CAUSATIVE-BARE-001',
      match.index,
      match.index + match[0].length,
      replacement,
      0.98,
      'SYN',
      `"${match[1]} ${match[2]}" takes a bare infinitive, not "${match[3]}".`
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

  // British "practise" (verb) + to-infinitive -> gerund. The American
  // spelling "practice to improve" is deliberately left alone: it is commonly
  // a legitimate purpose infinitive.
  const britishPractiseTo =
    /\b(practise|practises|practised|practising)\s+to\s+([a-z]+)\b/gi;
  while ((match = britishPractiseTo.exec(text)) !== null) {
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

  // "am used to work" -> "am used to working". Restrict to human subjects
  // and a following adjunct/end so passive "is used to carry out" (an
  // instrument or person employed for a task) is left alone.
  const beUsedTo =
    /\b((?:i|you|we|they|he|she|(?:my|his|her|our|their|the|a|an)\s+[a-z]+|[A-Z][a-z]+))\s+((?:am|is|are|was|were)(?:\s+not)?|isn['\u2019]t|aren['\u2019]t|wasn['\u2019]t|weren['\u2019]t)\s+used\s+to\s+([a-z]+)\b(?=\s*(?:[.,;:!?]|$|\b(?:at|by|in|on|during|every|after|before|when|while|here|there|alone|together|up|down|out|off|over|around|away|back|early|late)\b))/gi;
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
    // "He speaks very good English": the adjective "good" modifies the
    // following language noun, so "well" would be ungrammatical here.
    const afterGood = text.slice(match.index + match[0].length);
    if (/^\s+[A-Z][a-z]+\b/.test(afterGood)) continue;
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

  // "runs quick" -> "runs quickly". The preceding token must look like a
  // verb; adverbs ending in -s ("always", "sometimes") are not verbs, so
  // "The room is always quiet" must not become "always quietly".
  const FLAT_ADVERB_NON_VERB_PRECEDERS = new Set([
    'always', 'sometimes', 'perhaps', 'besides', 'towards', 'afterwards',
    'backwards', 'forwards', 'upwards', 'downwards', 'outwards', 'inwards',
    'sideways', 'anyways', 'nowadays', 'indoors', 'outdoors', 'upstairs',
    'downstairs', 'nevertheless', 'nonetheless', 'regardless', 'unless',
    'whereas', 'thus', 'across', 'yes',
  ]);
  const flatAdverb = new RegExp(
    `\\b([a-z]+(?:s|ed|ing))\\s+(${Object.keys(ADVERB_FROM_ADJECTIVE).join('|')})\\b(?=\\s*(?:[.,;:!?]|$))`,
    'gim'
  );
  while ((match = flatAdverb.exec(text)) !== null) {
    const preceding = match[1].toLowerCase();
    if (PERCEPTION_OR_COPULA_VERBS.has(preceding)) continue;
    if (FLAT_ADVERB_NON_VERB_PRECEDERS.has(preceding)) continue;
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
    /\b(Rarely|Seldom|Never|Hardly|Scarcely|Little|rarely|seldom|never|hardly|scarcely|little)\s+(he|she|it|they|we|you|I)\s+([a-z]+)\b/g;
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
    const support = doSupportFor(pronoun, verb);
    if (!support) continue;
    const { auxiliary, base } = support;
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
    const before = text.slice(Math.max(0, match.index - 48), match.index);
    // When a resumptive subject pronoun precedes the copula ("My brother he is
    // student"), SYN-RESUMPTIVE-SUBJECT-001 owns the "he is" span. Emit only
    // the noun insertion so both compatible edits compose without conflict.
    const afterResumptive =
      /\b(?:my|his|her|our|their|your)\s+[a-z]+\s+$/i.test(before);
    if (afterResumptive) {
      emit(
        out,
        text,
        'ART-MISSING-INDEFINITE-PROFESSION-001',
        match.index + match[0].length - match[3].length,
        match.index + match[0].length,
        `${article} ${nounText}`,
        0.98,
        'ART',
        `A singular countable profession noun after a copula takes the indefinite article "${article}".`
      );
      continue;
    }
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

const HAVING_BARE_VERBS = new Set([
  'finish', 'complete', 'review', 'submit', 'write', 'prepare', 'examine',
  'analyse', 'analyze', 'check', 'solve', 'build', 'make', 'take', 'give',
  'find', 'see', 'start', 'begin', 'end', 'close', 'open', 'sign', 'send',
  'receive', 'collect', 'gather', 'present', 'publish', 'discuss', 'consider',
  'assess', 'evaluate', 'describe', 'explain', 'identify', 'confirm', 'verify',
  'hold', 'conduct', 'read', 'learn', 'teach', 'think', 'bring', 'buy', 'pay',
  'say', 'tell', 'know', 'show', 'draw', 'grow', 'lead', 'meet', 'run', 'sit',
  'stand', 'sleep', 'speak', 'spend', 'understand', 'wear', 'win',
]);

function addNonFinitenessCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;

  // "Having finish the review, ..." -> "Having finished the review, ...".
  // "Having" selects the past participle; only curated bare verb bases that
  // are not already participles or gerunds qualify ("Having trouble ..." is
  // a noun phrase and must stay untouched).
  const HAVING_BASE = /\b(Having|having)\s+([a-z]+)\b/g;
  while ((match = HAVING_BASE.exec(text)) !== null) {
    const lower = match[2].toLowerCase();
    if (!HAVING_BARE_VERBS.has(lower)) continue;
    if (isPastParticipleToken(lower)) continue;
    const participle = baseToPastParticiple(lower);
    if (!participle || participle === lower) continue;
    const replacement = `${match[1]} ${matchCase(match[2], participle)}`;
    out.push({
      ruleId: 'TNS-HAVING-PARTICIPLE-001',
      start: match.index,
      end: match.index + match[0].length,
      original: match[0],
      replacement,
      confidence: 0.99,
      category: 'TNS',
      rationale: `The perfect opener "Having" requires the past participle "${participle}", not the bare base "${match[2]}".`,
      provenance: 'Irregular/regular participle morphology (baseToPastParticiple)',
    });
  }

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

/** True when the next sentence terminator after `position` is a question mark. */
function isQuestionAt(text: string, position: number): boolean {
  const rest = text.slice(position);
  const terminator = /[.!?]/.exec(rest);
  return terminator !== null && terminator[0] === '?';
}

/**
 * Additional tense/aspect, polarity and purpose frames that are recognised
 * from the surface string. Every edit reuses an existing auto-eligible rule
 * id so no new canonical rule has to be registered.
 */
function addAdditionalTenseAndFrameCandidates(
  text: string,
  out: CorrectionCandidate[]
): void {
  let match: RegExpExecArray | null;
  const AUX_OR_MODAL = new Set([
    'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'do', 'does', 'did', 'has', 'have', 'had',
    'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  ]);
  const PAST_MARKER =
    /\b(?:yesterday|last\s+(?:night|week|month|year|decade|century|weekend|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|morning|afternoon|evening|spring|summer|autumn|fall|winter)|(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:day|week|month|year|decade)s?\s+ago|previously|formerly|in\s+(?:19|20)\d{2})\b/i;

  // Past-time modal frame: "I must go ... yesterday" -> "I had to go ...";
  // "last year I can swim" -> "last year I could swim".
  {
    const MODAL_PAST = /\b(must|can)\s+([a-z]+)\b/gi;
    while ((match = MODAL_PAST.exec(text)) !== null) {
      const modal = match[1].toLowerCase();
      const verb = match[2].toLowerCase();
      if (AUX_OR_MODAL.has(verb)) continue;
      const info = presentVerbInfo(verb);
      const isBase =
        (info !== null &&
          info.agreement === 'non-third-singular' &&
          info.base === verb) ||
        BASE_VERBS.has(verb);
      if (!isBase) continue;
      // Clause-local past-time anchor: split at sentence punctuation/commas.
      let clauseStart = 0;
      let clauseEnd = text.length;
      for (const delimiter of ['.', ';', ',', '?', '!']) {
        const before = text.lastIndexOf(delimiter, match.index - 1);
        if (before + 1 > clauseStart) clauseStart = before + 1;
        const after = text.indexOf(delimiter, match.index + match[0].length);
        if (after >= 0 && after < clauseEnd) clauseEnd = after;
      }
      if (!PAST_MARKER.test(text.slice(clauseStart, clauseEnd))) continue;
      const replacement =
        modal === 'must'
          ? `${matchCase(match[1], 'had')} to ${match[2]}`
          : `${matchCase(match[1], 'could')} ${match[2]}`;
      emit(
        out,
        text,
        'TNS-PAST-FRAME-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.99,
        'TNS',
        `A modal in a past-time frame takes its past form: "${replacement}".`
      );
    }
  }

  // Future progressive in an explicit future time frame:
  // "At this time tomorrow I will travel" -> "... I will be traveling".
  {
    const STATIVE_VERBS = new Set([
      'be', 'have', 'has', 'had', 'do', 'does', 'did', 'know', 'believe',
      'understand', 'like', 'love', 'hate', 'want', 'need', 'prefer', 'own',
      'belong', 'seem', 'appear', 'cost', 'weigh', 'contain', 'consist',
      'exist', 'matter', 'mean', 'remember', 'forget', 'realize', 'realise',
      'recognize', 'recognise', 'agree', 'disagree', 'promise', 'doubt',
      'wish', 'hope', 'expect', 'feel', 'think', 'mind', 'care', 'depend',
      'deserve', 'fit', 'suit', 'lack', 'include', 'involve', 'require',
      'possess', 'equal', 'resemble', 'tend',
    ]);
    const FUTURE_PROGRESSIVE =
      /\b((?:at\s+)?this\s+time\s+(?:tomorrow|tonight|next\s+\w+))\b([^.;!?]{0,60}?)\b(will|shall)\s+([a-z]+)\b/gi;
    while ((match = FUTURE_PROGRESSIVE.exec(text)) !== null) {
      const verb = match[4].toLowerCase();
      if (STATIVE_VERBS.has(verb) || AUX_OR_MODAL.has(verb)) continue;
      if (verb.endsWith('ing')) continue;
      const info = presentVerbInfo(verb);
      const isBase =
        (info !== null &&
          info.agreement === 'non-third-singular' &&
          info.base === verb) ||
        BASE_VERBS.has(verb);
      if (!isBase) continue;
      const base = info?.base ?? verb;
      const start = match.index + match[0].lastIndexOf(match[3]);
      const end = match.index + match[0].length;
      const verbStart = end - match[4].length;
      const replacement = `${match[3]}${text.slice(
        start + match[3].length,
        verbStart
      )}be ${matchCase(match[4], toGerund(base))}`;
      emit(
        out,
        text,
        'TNS-FUTURE-TIME-CLAUSE-001',
        start,
        end,
        replacement,
        0.99,
        'TNS',
        `A future time frame ("${match[1]}") with an action verb takes the future progressive "${replacement}".`
      );
    }
  }

  // "It is the first time I visit this city" -> "... I have visited ...".
  {
    const FIRST_TIME =
      /\b(It|This|That)\s+is\s+the\s+first\s+time\s+(I|you|he|she|we|they|it)\s+([a-z]+)\b/gi;
    while ((match = FIRST_TIME.exec(text)) !== null) {
      const pronoun = match[2];
      const pronounLower = pronoun.toLowerCase();
      const verb = match[3].toLowerCase();
      if (AUX_OR_MODAL.has(verb) || verb.endsWith('ing')) continue;
      const info = presentVerbInfo(verb);
      if (!info) continue;
      const singularThird = ['he', 'she', 'it'].includes(pronounLower);
      if (singularThird) {
        if (
          info.agreement !== 'third-singular' ||
          thirdPersonSingular(info.base) !== verb
        ) {
          continue;
        }
      } else if (
        info.agreement !== 'non-third-singular' ||
        info.base !== verb
      ) {
        continue;
      }
      const auxiliary = singularThird ? 'has' : 'have';
      const participle = baseToPastParticiple(info.base);
      if (!participle) continue;
      const start = match.index + match[0].lastIndexOf(match[2]);
      const end = match.index + match[0].length;
      const replacement = `${pronoun} ${auxiliary} ${matchCase(
        match[3],
        participle
      )}`;
      emit(
        out,
        text,
        'SYN-AUX-MISSING-PERFECT-001',
        start,
        end,
        replacement,
        0.99,
        'SYN',
        `"It is the first time" introduces a present-perfect clause: "${replacement}".`
      );
    }
  }

  // "this is the best film I ever saw" -> "... I have ever seen".
  {
    const SUPERLATIVE_EVER =
      /\b(It|This|That)\s+is\s+the\s+(?:best|worst|greatest|finest|biggest|largest|smallest|highest|lowest|most\s+[a-z]+|[a-z]+est)\s+[a-z]+\s+(I|you|he|she|we|they|it)\s+ever\s+([a-z]+)\b/gi;
    while ((match = SUPERLATIVE_EVER.exec(text)) !== null) {
      const pronoun = match[2];
      const pronounLower = pronoun.toLowerCase();
      const verb = match[3].toLowerCase();
      if (AUX_OR_MODAL.has(verb)) continue;
      const base = baseFromIrregular(verb) ?? (/ed$/.test(verb) ? baseVerbFromPast(verb) : null);
      if (!base) continue;
      const participle = baseToPastParticiple(base);
      if (!participle) continue;
      const auxiliary = ['he', 'she', 'it'].includes(pronounLower)
        ? 'has'
        : 'have';
      const tail = `${pronoun} ever ${match[3]}`;
      if (!match[0].endsWith(tail)) continue;
      const start = match.index + match[0].length - tail.length;
      const end = match.index + match[0].length;
      const replacement = `${pronoun} ${auxiliary} ever ${matchCase(
        match[3],
        participle
      )}`;
      emit(
        out,
        text,
        'SYN-AUX-MISSING-PERFECT-001',
        start,
        end,
        replacement,
        0.99,
        'SYN',
        `A superlative with "ever" takes the present perfect: "${replacement}".`
      );
    }
  }

  // "It is two years since I have seen him" -> "since I saw him".
  {
    const SINCE_PERFECT =
      /\b(It|This|That)\s+(?:is|has\s+been)\s+[^.;!?]{1,60}?\bsince\s+(I|you|he|she|we|they|it)\s+(have|has)\s+([a-z]+)\b/gi;
    while ((match = SINCE_PERFECT.exec(text)) !== null) {
      const verb = match[4].toLowerCase();
      if (verb === 'been' || verb.endsWith('ing')) continue;
      const base = baseFromIrregular(verb) ?? baseVerbFromPast(verb);
      if (!base) continue;
      const past = baseToPastTense(base);
      if (!past) continue;
      const tail = `${match[3]} ${match[4]}`;
      if (!match[0].endsWith(tail)) continue;
      const start = match.index + match[0].length - tail.length;
      const end = match.index + match[0].length;
      const replacement = matchCase(match[3], past);
      emit(
        out,
        text,
        'TNS-PAST-FRAME-001',
        start,
        end,
        replacement,
        0.99,
        'TNS',
        `A "since" clause framed by "It is ... years" takes the simple past "${replacement}".`
      );
    }
  }

  // "since I was a child I live here" -> "since I was a child I have lived here".
  {
    const SINCE_PAST_MAIN =
      /\bsince\s+(I|you|he|she|we|they|it)\s+(was|were)\s+([^,.;!?]{1,50}?)(?:,)?\s+(I|you|he|she|we|they|it)\s+([a-z]+)\b/gi;
    while ((match = SINCE_PAST_MAIN.exec(text)) !== null) {
      const mainPronoun = match[4];
      const mainLower = mainPronoun.toLowerCase();
      const verb = match[5].toLowerCase();
      if (AUX_OR_MODAL.has(verb) || verb.endsWith('ing')) continue;
      const info = presentVerbInfo(verb);
      if (!info) continue;
      const singularThird = ['he', 'she', 'it'].includes(mainLower);
      if (singularThird) {
        if (
          info.agreement !== 'third-singular' ||
          thirdPersonSingular(info.base) !== verb
        ) {
          continue;
        }
      } else if (
        info.agreement !== 'non-third-singular' ||
        info.base !== verb
      ) {
        continue;
      }
      const participle = baseToPastParticiple(info.base);
      if (!participle) continue;
      const auxiliary = singularThird ? 'has' : 'have';
      const tail = `${mainPronoun} ${match[5]}`;
      if (!match[0].endsWith(tail)) continue;
      const start = match.index + match[0].length - tail.length;
      const end = match.index + match[0].length;
      const replacement = `${mainPronoun} ${auxiliary} ${matchCase(
        match[5],
        participle
      )}`;
      emit(
        out,
        text,
        'SYN-AUX-MISSING-PERFECT-001',
        start,
        end,
        replacement,
        0.99,
        'SYN',
        `A present main clause after a past "since" clause takes the present perfect: "${replacement}".`
      );
    }
  }

  // Purpose "for + base verb + object" is a learner calque; standard English
  // uses the infinitive of purpose: "for study English" -> "to study English";
  // "for improve his writing" -> "to improve his writing".
  {
    const OBJECT_STARTERS = new Set([
      'the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'your', 'his',
      'her', 'its', 'our', 'their', 'some', 'any', 'every', 'each', 'no',
      'all', 'both', 'several', 'many', 'few',
    ]);
    const FOR_PURPOSE = /\bfor\s+([a-z]+)\b(?=\s+([A-Za-z]+)\b)/gi;
    while ((match = FOR_PURPOSE.exec(text)) !== null) {
      const word = match[1].toLowerCase();
      const next = match[2];
      const nextLower = next.toLowerCase();
      const objectStarter =
        OBJECT_STARTERS.has(nextLower) ||
        /^\d+$/.test(next) ||
        /^[A-Z][a-z]+$/.test(next);
      if (!objectStarter) continue;
      const motionPurpose =
        /\b(?:come|came|comes|go|went|goes|travel|traveled|travelled|travels|arrive|arrived|arrives|visit|visited|visits)\s+(?:here|there|(?:to|at|in)\s+(?:the\s+)?[a-z][a-z'-]*(?:\s+[a-z][a-z'-]*)?)\s*$/i.test(
          text.slice(Math.max(0, match.index - 60), match.index)
        );
      const purposeBase = word.endsWith('ing') ? baseFromGerund(word) : word;
      if (motionPurpose && purposeBase && BASE_VERBS.has(purposeBase)) {
        const forWord = match[0].slice(0, 3);
        emit(
          out,
          text,
          'SYN-MOTION-PURPOSE-INF-001',
          match.index,
          match.index + match[0].length,
          `${matchCase(forWord, 'to')} ${matchCase(match[1], purposeBase)}`,
          0.99,
          'SYN',
          'Use a to-infinitive to express the purpose of coming, going, or traveling to a place.'
        );
        continue;
      }
      if (word.endsWith('ing') || AUX_OR_MODAL.has(word)) continue;
      const info = presentVerbInfo(word);
      if (
        !info ||
        info.agreement !== 'non-third-singular' ||
        info.base !== word
      ) {
        continue;
      }
      // presentVerbInfo accepts almost any surface as a default base; gate the
      // purpose rewrite on a genuine lexical verb reading so "for the meeting"
      // and "for many students" stay untouched.
      if (!BASE_VERBS.has(word) && nlp(word).verbs().length === 0) continue;
      const replacement = `to ${matchCase(match[1], word)}`;
      emit(
        out,
        text,
        'SYN-PURPOSE-INFINITIVE-001',
        match.index,
        match.index + match[0].length,
        replacement,
        0.98,
        'SYN',
        `A purpose complement takes the infinitive of purpose: "${replacement}".`
      );
    }
  }

  // Polarity-sensitive "already"/"yet" in perfect clauses:
  // "hasn't arrived already" -> "hasn't arrived yet";
  // "have yet finished" -> "have already finished".
  {
    const NEGATIVE_AUX =
      /^(?:has|have|had|is|are|was|were|do|does|did|can|could|will|would|shall|should|may|might|must)n['\u2019]t$/i;
    const negAlready = /\b([A-Za-z]+n['\u2019]t)\s+([a-z]+)\s+already\b/gi;
    while ((match = negAlready.exec(text)) !== null) {
      if (!NEGATIVE_AUX.test(match[1])) continue;
      if (!isPastParticipleToken(match[2])) continue;
      const start = match.index + match[0].lastIndexOf('already');
      emit(
        out,
        text,
        'WORD-ORDER-FREQ-ADVERB-001',
        start,
        start + 'already'.length,
        matchCase(text.slice(start, start + 'already'.length), 'yet'),
        0.99,
        'ADV',
        'A negative perfect clause takes "yet", not "already".'
      );
    }
    const notAlready =
      /\b((?:has|have|had|is|are|was|were|do|does|did|can|could|will|would|shall|should|may|might|must)\s+not)\s+([a-z]+)\s+already\b/gi;
    while ((match = notAlready.exec(text)) !== null) {
      if (!isPastParticipleToken(match[2])) continue;
      const start = match.index + match[0].lastIndexOf('already');
      emit(
        out,
        text,
        'WORD-ORDER-FREQ-ADVERB-001',
        start,
        start + 'already'.length,
        matchCase(text.slice(start, start + 'already'.length), 'yet'),
        0.99,
        'ADV',
        'A negative perfect clause takes "yet", not "already".'
      );
    }
    const affirmativeYet = /\b(have|has|had)\s+yet\s+([a-z]+)\b/gi;
    while ((match = affirmativeYet.exec(text)) !== null) {
      const next = match[2].toLowerCase();
      if (next === 'to' || next === 'be' || next === 'been') continue;
      if (!isPastParticipleToken(next)) continue;
      const start = match.index + match[0].indexOf('yet');
      emit(
        out,
        text,
        'WORD-ORDER-FREQ-ADVERB-001',
        start,
        start + 'yet'.length,
        matchCase(text.slice(start, start + 'yet'.length), 'already'),
        0.99,
        'ADV',
        'An affirmative perfect clause takes "already", not "yet".'
      );
    }
  }

  // "no sooner had we left when the phone rang" -> "... than ...".
  {
    const NO_SOONER_WHEN =
      /\bno\s+sooner\s+(?:had|have|has|did|do|does|was|were|is|are|will|would|can|could|should)\b[^.;!?]{0,80}?\swhen\b/gi;
    while ((match = NO_SOONER_WHEN.exec(text)) !== null) {
      const start = match.index + match[0].lastIndexOf('when');
      const end = start + 'when'.length;
      emit(
        out,
        text,
        'SYN-BARELY-WHEN-001',
        start,
        end,
        matchCase(text.slice(start, end), 'than'),
        0.99,
        'SYN',
        'The correlative "no sooner ... than" takes "than", not "when".'
      );
    }
  }

  // Question do-support with an inflected main verb:
  // "Did she called you?" -> "Did she call you?";
  // "didn't he knew?" -> "didn't he know?".
  {
    const SUBJECT =
      '(?:I|you|he|she|it|we|they|(?:the|a|an|this|that|these|those|my|your|his|her|our|their)\\s+[a-z]+)';
    const DID_QUESTION = new RegExp(
      `\\b(did|didn't|did\\s+not)\\s+${SUBJECT}\\s+([a-z]+)\\b`,
      'gi'
    );
    while ((match = DID_QUESTION.exec(text)) !== null) {
      if (!isQuestionAt(text, match.index + match[0].length)) continue;
      const verb = match[2].toLowerCase();
      const base = baseFromIrregular(verb) ?? (/ed$/.test(verb) ? baseVerbFromPast(verb) : null);
      if (!base || base === verb) continue;
      const start = match.index + match[0].length - match[2].length;
      const end = match.index + match[0].length;
      emit(
        out,
        text,
        'TNS-DO-SUPPORT-BASE-001',
        start,
        end,
        matchCase(match[2], base),
        0.99,
        'TNS',
        `Do-support takes the base verb "${base}", not "${match[2]}".`
      );
    }
    const DOES_QUESTION = new RegExp(
      `\\b(does|doesn't|does\\s+not)\\s+${SUBJECT}\\s+([a-z]+)\\b`,
      'gi'
    );
    while ((match = DOES_QUESTION.exec(text)) !== null) {
      if (!isQuestionAt(text, match.index + match[0].length)) continue;
      const verb = match[2].toLowerCase();
      const info = presentVerbInfo(verb);
      if (
        !info ||
        info.agreement !== 'third-singular' ||
        thirdPersonSingular(info.base) !== verb
      ) {
        continue;
      }
      const start = match.index + match[0].length - match[2].length;
      const end = match.index + match[0].length;
      emit(
        out,
        text,
        'TNS-AUX-BASE-001',
        start,
        end,
        matchCase(match[2], info.base),
        0.99,
        'TNS',
        `Do-support takes the base verb "${info.base}", not "${match[2]}".`
      );
    }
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

  candidates.push(...analyzeComplexAgreementCandidates(text));
  candidates.push(...analyzeL1TransferCandidates(text));
  addWordFormCandidates(text, candidates);
  addWaveOneCandidates(text, candidates);
  addPronounCaseCandidates(text, candidates);
  addMeasureAndQuantifierCandidates(text, candidates);
  addTenseAndAgreementCandidates(text, candidates);
  addAdditionalTenseAndFrameCandidates(text, candidates);
  addWaveTwoValencyCandidates(text, candidates);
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

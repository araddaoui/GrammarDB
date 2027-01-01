/**
 * English morphology engine.
 *
 * `compromise` is an excellent tagger but an unreliable conjugator: it returns
 * no paradigm for common verbs such as "describes" and mis-tags some verbs out
 * of context. Grammar correction needs a deterministic paradigm, so this module
 * derives present-tense agreement, participles and gerunds from spelling rules
 * plus a table of irregular verbs.
 *
 * Agreement is modelled the way English actually works: only the third-person
 * singular takes -s. First person ("I write"), second person ("you write") and
 * all plurals ("they write") share the base form. Treating "I" as an ordinary
 * singular is what produced the "I writes" regression.
 */
import { isKnownWord } from './spellcheck';
import { IRREGULAR_PLURALS, SINGULAR_LOOKING_PLURALS, isMassNoun } from './lexicon';

export type AgreementClass = 'third-singular' | 'non-third-singular';
export type GrammaticalPerson = 'first' | 'second' | 'third';

export interface PresentVerbInfo {
  /** Infinitive/base form. */
  base: string;
  agreement: AgreementClass;
}

/** base -> third-person singular, where the regular spelling rule would fail. */
const IRREGULAR_THIRD: Readonly<Record<string, string>> = Object.freeze({
  be: 'is',
  have: 'has',
  do: 'does',
  go: 'goes',
  say: 'says',
});

/** Inflected present/copula form -> base form. */
const PRESENT_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  am: 'be',
  is: 'be',
  are: 'be',
  was: 'be',
  were: 'be',
  have: 'have',
  has: 'have',
  do: 'do',
  does: 'do',
});

/** Agreement of the copula/auxiliary surface forms. */
const PRESENT_AGREEMENT: Readonly<Record<string, AgreementClass>> = Object.freeze({
  am: 'non-third-singular',
  is: 'third-singular',
  was: 'third-singular',
  has: 'third-singular',
  does: 'third-singular',
  are: 'non-third-singular',
  were: 'non-third-singular',
  have: 'non-third-singular',
  do: 'non-third-singular',
});

/**
 * Base verbs that genuinely end in "-ed". Every other word with that ending is
 * a past tense or past participle, not a present-tense base ("used", "wrote").
 * Treating a participle as a base made the passive analyser produce forms such
 * as "useded".
 */
const BASE_ED_VERBS: ReadonlySet<string> = new Set([
  'bleed', 'breed', 'embed', 'exceed', 'feed', 'need', 'overfeed', 'proceed',
  'seed', 'shed', 'shred', 'sled', 'speed', 'succeed', 'underfeed', 'wed',
  'weed',
]);

/**
 * Irregular past / past-participle forms. Used to recognise participles and to
 * recover a base form for compound tenses ("have went" -> "have gone").
 */
export const IRREGULAR_VERBS: Readonly<
  Record<string, { past: string; participle: string }>
> = Object.freeze({
  arise: { past: 'arose', participle: 'arisen' },
  awake: { past: 'awoke', participle: 'awoken' },
  be: { past: 'was', participle: 'been' },
  bear: { past: 'bore', participle: 'borne' },
  beat: { past: 'beat', participle: 'beaten' },
  become: { past: 'became', participle: 'become' },
  begin: { past: 'began', participle: 'begun' },
  bend: { past: 'bent', participle: 'bent' },
  bet: { past: 'bet', participle: 'bet' },
  bind: { past: 'bound', participle: 'bound' },
  bite: { past: 'bit', participle: 'bitten' },
  bleed: { past: 'bled', participle: 'bled' },
  blow: { past: 'blew', participle: 'blown' },
  break: { past: 'broke', participle: 'broken' },
  breed: { past: 'bred', participle: 'bred' },
  bring: { past: 'brought', participle: 'brought' },
  build: { past: 'built', participle: 'built' },
  burn: { past: 'burned', participle: 'burned' },
  burst: { past: 'burst', participle: 'burst' },
  buy: { past: 'bought', participle: 'bought' },
  catch: { past: 'caught', participle: 'caught' },
  choose: { past: 'chose', participle: 'chosen' },
  come: { past: 'came', participle: 'come' },
  cost: { past: 'cost', participle: 'cost' },
  cut: { past: 'cut', participle: 'cut' },
  deal: { past: 'dealt', participle: 'dealt' },
  dig: { past: 'dug', participle: 'dug' },
  do: { past: 'did', participle: 'done' },
  draw: { past: 'drew', participle: 'drawn' },
  drink: { past: 'drank', participle: 'drunk' },
  drive: { past: 'drove', participle: 'driven' },
  eat: { past: 'ate', participle: 'eaten' },
  fall: { past: 'fell', participle: 'fallen' },
  feed: { past: 'fed', participle: 'fed' },
  feel: { past: 'felt', participle: 'felt' },
  fight: { past: 'fought', participle: 'fought' },
  find: { past: 'found', participle: 'found' },
  fly: { past: 'flew', participle: 'flown' },
  forget: { past: 'forgot', participle: 'forgotten' },
  forgive: { past: 'forgave', participle: 'forgiven' },
  freeze: { past: 'froze', participle: 'frozen' },
  get: { past: 'got', participle: 'gotten' },
  give: { past: 'gave', participle: 'given' },
  go: { past: 'went', participle: 'gone' },
  grow: { past: 'grew', participle: 'grown' },
  hang: { past: 'hung', participle: 'hung' },
  have: { past: 'had', participle: 'had' },
  hear: { past: 'heard', participle: 'heard' },
  hide: { past: 'hid', participle: 'hidden' },
  hit: { past: 'hit', participle: 'hit' },
  hold: { past: 'held', participle: 'held' },
  hurt: { past: 'hurt', participle: 'hurt' },
  keep: { past: 'kept', participle: 'kept' },
  know: { past: 'knew', participle: 'known' },
  lay: { past: 'laid', participle: 'laid' },
  lead: { past: 'led', participle: 'led' },
  leave: { past: 'left', participle: 'left' },
  lend: { past: 'lent', participle: 'lent' },
  let: { past: 'let', participle: 'let' },
  lie: { past: 'lay', participle: 'lain' },
  lose: { past: 'lost', participle: 'lost' },
  make: { past: 'made', participle: 'made' },
  mean: { past: 'meant', participle: 'meant' },
  meet: { past: 'met', participle: 'met' },
  pay: { past: 'paid', participle: 'paid' },
  put: { past: 'put', participle: 'put' },
  read: { past: 'read', participle: 'read' },
  ride: { past: 'rode', participle: 'ridden' },
  ring: { past: 'rang', participle: 'rung' },
  rise: { past: 'rose', participle: 'risen' },
  run: { past: 'ran', participle: 'run' },
  say: { past: 'said', participle: 'said' },
  see: { past: 'saw', participle: 'seen' },
  seek: { past: 'sought', participle: 'sought' },
  sell: { past: 'sold', participle: 'sold' },
  send: { past: 'sent', participle: 'sent' },
  set: { past: 'set', participle: 'set' },
  shake: { past: 'shook', participle: 'shaken' },
  shine: { past: 'shone', participle: 'shone' },
  shoot: { past: 'shot', participle: 'shot' },
  show: { past: 'showed', participle: 'shown' },
  shut: { past: 'shut', participle: 'shut' },
  sing: { past: 'sang', participle: 'sung' },
  sink: { past: 'sank', participle: 'sunk' },
  sit: { past: 'sat', participle: 'sat' },
  sleep: { past: 'slept', participle: 'slept' },
  speak: { past: 'spoke', participle: 'spoken' },
  spend: { past: 'spent', participle: 'spent' },
  spread: { past: 'spread', participle: 'spread' },
  spring: { past: 'sprang', participle: 'sprung' },
  stand: { past: 'stood', participle: 'stood' },
  steal: { past: 'stole', participle: 'stolen' },
  stick: { past: 'stuck', participle: 'stuck' },
  sting: { past: 'stung', participle: 'stung' },
  strike: { past: 'struck', participle: 'struck' },
  swear: { past: 'swore', participle: 'sworn' },
  sweep: { past: 'swept', participle: 'swept' },
  swim: { past: 'swam', participle: 'swum' },
  take: { past: 'took', participle: 'taken' },
  teach: { past: 'taught', participle: 'taught' },
  tear: { past: 'tore', participle: 'torn' },
  tell: { past: 'told', participle: 'told' },
  think: { past: 'thought', participle: 'thought' },
  throw: { past: 'threw', participle: 'thrown' },
  understand: { past: 'understood', participle: 'understood' },
  wake: { past: 'woke', participle: 'woken' },
  wear: { past: 'wore', participle: 'worn' },
  win: { past: 'won', participle: 'won' },
  write: { past: 'wrote', participle: 'written' },
  // --- Cambridge In Use irregular-verb completion --------------------------
  // Added so the overregularization and participle families see the full list
  // with zero new rules. Bases whose regularised "-ed" form is itself a real
  // word (broadcast, kneel, light) are excluded from past-tense
  // overregularization via AMBIGUOUS_OVERREGULARIZED_BASES in broadCoverage.
  broadcast: { past: 'broadcast', participle: 'broadcast' },
  creep: { past: 'crept', participle: 'crept' },
  flee: { past: 'fled', participle: 'fled' },
  forbid: { past: 'forbade', participle: 'forbidden' },
  kneel: { past: 'knelt', participle: 'knelt' },
  light: { past: 'lit', participle: 'lit' },
  // "sew" is intentionally omitted: Cambridge lists both "sewed" and "sewn"
  // as valid, so correcting either would enforce one dialect over the other.
  shrink: { past: 'shrank', participle: 'shrunk' },
  slide: { past: 'slid', participle: 'slid' },
  spit: { past: 'spat', participle: 'spat' },
  stink: { past: 'stank', participle: 'stunk' },
  swing: { past: 'swung', participle: 'swung' },
  weep: { past: 'wept', participle: 'wept' },
});

const PARTICIPLE_TO_BASE = new Map<string, string>();
for (const [base, forms] of Object.entries(IRREGULAR_VERBS)) {
  PARTICIPLE_TO_BASE.set(forms.participle, base);
  PARTICIPLE_TO_BASE.set(forms.past, base);
}

/** Verbs that double their final consonant before -ing/-ed. */
const DOUBLE_FINAL = new Set([
  'admit',
  'begin',
  'commit',
  'control',
  'equip',
  'forget',
  'occur',
  'permit',
  'prefer',
  'refer',
  'regret',
  'submit',
  'transfer',
  'travel',
]);

function countVowelGroups(word: string): number {
  const matches = word.toLowerCase().match(/[aeiouy]+/g);
  return matches ? matches.length : 0;
}

/** Third-person singular form of a base verb. */
export function thirdPersonSingular(base: string): string {
  const lower = base.toLowerCase();
  if (IRREGULAR_THIRD[lower]) return IRREGULAR_THIRD[lower];
  if (lower.endsWith('s') || lower.endsWith('x') || lower.endsWith('z')) return `${base}es`;
  if (lower.endsWith('ch') || lower.endsWith('sh')) return `${base}es`;
  if (lower.endsWith('o')) return `${base}es`;
  if (/[^aeiou]y$/.test(lower)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

/** Gerund/present-participle form of a base verb. */
export function gerund(base: string): string {
  const lower = base.toLowerCase();
  if (lower === 'be') return 'being';
  if (lower.endsWith('ie')) return `${base.slice(0, -2)}ying`;
  if (lower.endsWith('ee') || lower.endsWith('ye') || lower.endsWith('oe')) return `${base}ing`;
  if (lower.endsWith('e')) return `${base.slice(0, -1)}ing`;
  if (DOUBLE_FINAL.has(lower)) return `${base}${base.slice(-1)}ing`;
  if (
    countVowelGroups(lower) === 1 &&
    /[^aeiou][aeiou][^aeiouwxy]$/.test(lower)
  ) {
    return `${base}${base.slice(-1)}ing`;
  }
  return `${base}ing`;
}

/**
 * Recover a base form from a present-tense surface form. Returns null when the
 * word does not look like an inflected verb (or is itself a base with no -s).
 */
export function baseFromPresent(word: string): string | null {
  const lower = word.toLowerCase();
  if (PRESENT_ALIASES[lower] && lower !== 'do' && lower !== 'have') {
    return PRESENT_ALIASES[lower];
  }
  // "goes" is ambiguous under the regular -es rule: stripping the -s yields
  // "goe", which some dictionaries list as a historical spelling. The base is
  // the verb "go", so resolve this frequent form explicitly rather than
  // relying on dictionary membership.
  if (lower === 'goes') return 'go';
  if (lower.endsWith('ies') && isKnownWord(`${lower.slice(0, -3)}y`)) {
    return `${lower.slice(0, -3)}y`;
  }
  if (lower.endsWith('es')) {
    const stripS = lower.slice(0, -1);
    const stripEs = lower.slice(0, -2);
    // "describes" -> describe, "uses" -> use: a base ending in -e simply takes -s.
    if (/e$/.test(stripS) && isKnownWord(stripS)) return stripS;
    if (isKnownWord(stripEs)) return stripEs;
    if (isKnownWord(stripS)) return stripS;
  }
  if (lower.endsWith('s') && !/(ss|us|is|as)$/.test(lower)) {
    const stripS = lower.slice(0, -1);
    if (isKnownWord(stripS)) return stripS;
  }
  return null;
}

/**
 * Classify a present-tense verb surface form and return its base.
 * Returns null for past tense, participles and gerunds.
 */
export function presentVerbInfo(word: string): PresentVerbInfo | null {
  const lower = word.toLowerCase();
  // Contractions and hyphenated forms ("doesn't", "mother-in-law") are never
  // inflected for agreement here; inflecting them produces "doesn'ts".
  if (!/^[a-z]+$/.test(lower)) return null;
  // A past form that differs from its base ("had", "wrote") is not a present
  // base and must never receive a third-person -s ("hads").
  const irregularBase = PARTICIPLE_TO_BASE.get(lower);
  if (irregularBase && irregularBase !== lower && !PRESENT_ALIASES[lower]) return null;
  // A word ending in "-ed" is a past tense or participle unless it is one of the
  // few base verbs that genuinely end that way ("need", "feed"). Without this,
  // "used" was classified as a bare present base and became "useded".
  if (lower.endsWith('ed') && !BASE_ED_VERBS.has(lower)) return null;
  if (PRESENT_AGREEMENT[lower]) {
    return { base: PRESENT_ALIASES[lower], agreement: PRESENT_AGREEMENT[lower] };
  }
  const base = baseFromPresent(lower);
  if (base && thirdPersonSingular(base) === lower) {
    return { base, agreement: 'third-singular' };
  }
  // A bare base form (no -s inflection).
  if (thirdPersonSingular(lower) !== lower) {
    return { base: lower, agreement: 'non-third-singular' };
  }
  return null;
}

/** Produce the correctly agreeing present-tense form of `base`. */
export function agreeVerb(
  base: string,
  agreement: AgreementClass,
  person: GrammaticalPerson = 'third'
): string {
  const lower = base.toLowerCase();
  if (lower === 'be') {
    if (agreement === 'third-singular') return 'is';
    return person === 'first' ? 'am' : 'are';
  }
  if (lower === 'have') return agreement === 'third-singular' ? 'has' : 'have';
  if (lower === 'do') return agreement === 'third-singular' ? 'does' : 'do';
  return agreement === 'third-singular' ? thirdPersonSingular(base) : base;
}

/** True when a surface form is a third-person singular present verb. */
export function isThirdPersonSingular(word: string): boolean {
  return presentVerbInfo(word)?.agreement === 'third-singular';
}

/** Base form for an irregular past/participle, when known. */
export function baseFromIrregular(word: string): string | null {
  return PARTICIPLE_TO_BASE.get(word.toLowerCase()) ?? null;
}

/**
 * Base form for a regular past-tense / past-participle form ("examined" ->
 * "examine", "studied" -> "study"). Returns null for base verbs that merely
 * end in "-ed" ("need", "feed") and for words not recognised as verbs.
 */
export function baseFromPast(word: string): string | null {
  const lower = word.toLowerCase();
  const irregular = baseFromIrregular(lower);
  if (irregular) return irregular;
  if (BASE_ED_VERBS.has(lower)) return null;
  if (/ied$/.test(lower)) {
    const candidate = `${lower.slice(0, -3)}y`;
    return isKnownWord(candidate) ? candidate : null;
  }
  if (!/ed$/.test(lower) || lower.length < 4) return null;
  const stem = lower.slice(0, -2);
  if (/([b-df-hj-np-tv-z])\1$/.test(stem)) {
    const collapsed = stem.slice(0, -1);
    if (collapsed.length >= 3 && isKnownWord(collapsed)) return collapsed;
  }
  const withE = `${stem}e`;
  if (isKnownWord(withE)) return withE;
  if (isKnownWord(stem)) return stem;
  return null;
}

/** True when a word is a past participle of a known irregular verb. */
export function isIrregularParticiple(word: string): boolean {
  const lower = word.toLowerCase();
  for (const forms of Object.values(IRREGULAR_VERBS)) {
    if (forms.participle === lower) return true;
  }
  return false;
}

/**
 * Recover a base verb from its gerund/present-participle form.
 * Returns null when the input does not look like a gerund.
 */
export function baseFromGerund(word: string): string | null {
  const lower = word.toLowerCase();
  if (lower.endsWith('ying')) {
    const candidate = `${lower.slice(0, -4)}ie`;
    if (isKnownWord(candidate)) return candidate;
  }
  if (!lower.endsWith('ing') || lower.length <= 4) return null;
  // Silent-e verbs whose bare stem is also an unrelated known word
  // ("writing" -> "write", not the archaic "writ"; "riding" -> "ride", not
  // "rid").
  const SILENT_E_GERUNDS: Readonly<Record<string, string>> = {
    writing: 'write', biting: 'bite', hiding: 'hide', riding: 'ride',
    caring: 'care', scaring: 'scare', hoping: 'hope', taping: 'tape',
    pining: 'pine', dining: 'dine', rating: 'rate', hating: 'hate',
    noting: 'note', timing: 'time', filing: 'file', sharing: 'share',
    driving: 'drive', giving: 'give', living: 'live', making: 'make',
    taking: 'take', coming: 'come', using: 'use', having: 'have',
    moving: 'move', losing: 'lose', closing: 'close', choosing: 'choose',
    providing: 'provide', deciding: 'decide', describing: 'describe',
    changing: 'change', managing: 'manage', arranging: 'arrange',
    encouraging: 'encourage', urging: 'urge', charging: 'charge',
    judging: 'judge', damaging: 'damage', engaging: 'engage',
    challenging: 'challenge', acknowledging: 'acknowledge',
    noticing: 'notice', replacing: 'replace', producing: 'produce',
    reducing: 'reduce', introducing: 'introduce', increasing: 'increase',
    announcing: 'announce', advancing: 'advance', servicing: 'service',
    convincing: 'convince', forcing: 'force',
  };
  if (SILENT_E_GERUNDS[lower]) return SILENT_E_GERUNDS[lower];
  const stem = lower.slice(0, -3);
  if (/([b-df-hj-np-rtv-z])\1$/.test(stem) && isKnownWord(stem.slice(0, -1))) {
    return stem.slice(0, -1);
  }
  if (isKnownWord(stem)) return stem;
  if (isKnownWord(`${stem}e`)) return `${stem}e`;
  return null;
}

/**
 * True when a surface noun is a regular count plural. Mass nouns, irregular
 * singular-looking plurals and words that merely end in -s (analysis, this)
 * are excluded.
 */
export function isCountPlural(word: string): boolean {
  const lower = word.toLowerCase();
  if (IRREGULAR_PLURALS.has(lower)) return true;
  if (isMassNoun(lower) || SINGULAR_LOOKING_PLURALS.has(lower)) return false;
  if (!lower.endsWith('s')) return false;
  if (/(ss|us|is|as)$/.test(lower)) return false;
  return true;
}

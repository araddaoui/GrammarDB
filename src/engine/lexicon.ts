/**
 * Shared lexical knowledge for the broad-coverage analyser.
 *
 * The deterministic regex pack is deliberately narrow. This file holds the
 * *data* that lets a small number of general rules cover whole error families
 * (spelling, countability, agreement, possessives, adverb formation) without
 * authoring one regex per word. Every entry is a documented exception to the
 * general rule, not a one-off correction.
 */

export const COMMON_TYPOS: Readonly<Record<string, string>> = Object.freeze({
  aboves: 'above',
  achived: 'achieved',
  accross: 'across',
  acheive: 'achieve',
  adress: 'address',
  agressive: 'aggressive',
  alot: 'a lot',
  apparant: 'apparent',
  arguement: 'argument',
  athiest: 'atheist',
  basicly: 'basically',
  begining: 'beginning',
  beleif: 'belief',
  beleive: 'believe',
  calender: 'calendar',
  cemetary: 'cemetery',
  comming: 'coming',
  commited: 'committed',
  concious: 'conscious',
  definately: 'definitely',
  dependant: 'dependent',
  developement: 'development',
  dissapear: 'disappear',
  embarass: 'embarrass',
  enviroment: 'environment',
  existance: 'existence',
  experiance: 'experience',
  familar: 'familiar',
  finaly: 'finally',
  foriegn: 'foreign',
  freind: 'friend',
  gaurd: 'guard',
  goverment: 'government',
  grammer: 'grammar',
  happend: 'happened',
  immediatly: 'immediately',
  independant: 'independent',
  knowlege: 'knowledge',
  libary: 'library',
  maintainance: 'maintenance',
  neccessary: 'necessary',
  noticable: 'noticeable',
  occassion: 'occasion',
  occured: 'occurred',
  occuring: 'occurring',
  persue: 'pursue',
  posession: 'possession',
  priviledge: 'privilege',
  probaly: 'probably',
  publically: 'publicly',
  reccomend: 'recommend',
  recieve: 'receive',
  recieved: 'received',
  refered: 'referred',
  relevent: 'relevant',
  religous: 'religious',
  remeber: 'remember',
  resistence: 'resistance',
  seperate: 'separate',
  succesful: 'successful',
  supercede: 'supersede',
  teh: 'the',
  thier: 'their',
  tommorow: 'tomorrow',
  truely: 'truly',
  unecessary: 'unnecessary',
  untill: 'until',
  usefull: 'useful',
  vaccuum: 'vacuum',
  wierd: 'weird',
  woth: 'with',
  writting: 'writing',
});

/**
 * Uncountable / mass nouns. A plural -s form is not a normal count plural.
 * Only include nouns where the plural is unambiguously non-standard in
 * ordinary English; ambiguous nouns (work/works, business/businesses) stay out.
 */
export const MASS_NOUNS: ReadonlySet<string> = new Set([
  'advice',
  'baggage',
  'equipment',
  'evidence',
  'feedback',
  'firmware',
  'furniture',
  'hardware',
  'homework',
  'information',
  'knowledge',
  'luggage',
  'machinery',
  'merchandise',
  'musculature',
  'research',
  'software',
  'training',
  'traffic',
  'vocabulary',
  'water',
  'weather',
]);

/**
 * Plural count forms that also have a mass singular reading after "less":
 * "there was less noise" is uncountable, unlike "there were fewer errors".
 */
export const LESS_MASS_PLURALS: Readonly<Record<string, string>> = Object.freeze({
  noises: 'noise',
});

/** Explicit plural -> mass singular map, including spelling variants. */
export const MASS_NOUN_PLURALS: Readonly<Record<string, string>> = Object.freeze({
  advices: 'advice',
  baggages: 'baggage',
  equipments: 'equipment',
  evidences: 'evidence',
  feedbacks: 'feedback',
  furnitures: 'furniture',
  informations: 'information',
  knowledges: 'knowledge',
  luggages: 'luggage',
  machineries: 'machinery',
  merchandises: 'merchandise',
  musculatures: 'musculature',
  researches: 'research',
  softwares: 'software',
  trainings: 'training',
  traffics: 'traffic',
  vocabularies: 'vocabulary',
  waters: 'water',
  weathers: 'weather',
});

/**
 * Nouns whose plural is not formed by adding -s, or which are already plural.
 * Used by the subject-number heuristic.
 */
export const IRREGULAR_PLURALS: ReadonlySet<string> = new Set([
  'bacteria',
  'children',
  'criteria',
  'data',
  'feet',
  'geese',
  'men',
  'mice',
  'people',
  'phenomena',
  'police',
  'teeth',
  'women',
  // Plural-only nouns: these take plural agreement even when the tagger
  // labels them uncountable ("His earnings were high", "The goods are here").
  'arms',
  'belongings',
  'clothes',
  'congratulations',
  'earnings',
  'goods',
  'outskirts',
  'premises',
  'riches',
  'sales',
  'savings',
  'surroundings',
  'thanks',
  'wages',
]);

/**
 * Singular-looking words that are plural, or whose number is genuinely
 * ambiguous. The agreement analyser must not guess.
 */
export const SINGULAR_LOOKING_PLURALS: ReadonlySet<string> = new Set([
  'aircraft',
  'athletics',
  'bias',
  'bus',
  'canvas',
  'chaos',
  'corpus',
  'deer',
  'diabetes',
  'economics',
  'electronics',
  'ethics',
  'fish',
  'gas',
  'gymnastics',
  'headquarters',
  'lens',
  'mathematics',
  'means',
  'measles',
  'mumps',
  'news',
  'offspring',
  'physics',
  'politics',
  'rabies',
  'series',
  'sheep',
  'species',
  'statistics',
  'status',
]);

export const QUANTIFIER_DETERMINERS: ReadonlySet<string> = new Set([
  'several',
  'many',
  'few',
  'both',
  'various',
  'numerous',
  'multiple',
  'countless',
]);

/**
 * Person/role nouns that can stand before a body-part noun in a compound
 * ("writer brain" -> "writer's brain"). Kept deliberately small and concrete;
 * abstract nouns are excluded because "system brain" is not a possessive.
 */
export const PERSON_NOUNS: ReadonlySet<string> = new Set([
  'actor',
  'actress',
  'artist',
  'athlete',
  'author',
  'child',
  'coach',
  'colleague',
  'customer',
  'designer',
  'doctor',
  'driver',
  'editor',
  'employee',
  'engineer',
  'farmer',
  'friend',
  'guest',
  'host',
  'human',
  'journalist',
  'lawyer',
  'manager',
  'member',
  'musician',
  'nurse',
  'parent',
  'patient',
  'person',
  'player',
  'poet',
  'reader',
  'researcher',
  'scientist',
  'speaker',
  'student',
  'teacher',
  'user',
  'visitor',
  'volunteer',
  'worker',
  'writer',
]);

export const BODY_PART_NOUNS: ReadonlySet<string> = new Set([
  'arm',
  'arms',
  'back',
  'blood',
  'body',
  'brain',
  'chest',
  'ear',
  'ears',
  'eye',
  'eyes',
  'face',
  'feet',
  'finger',
  'fingers',
  'foot',
  'hand',
  'hands',
  'head',
  'heart',
  'knee',
  'knees',
  'leg',
  'legs',
  'lung',
  'lungs',
  'mind',
  'mouth',
  'muscle',
  'muscles',
  'neck',
  'nose',
  'shoulder',
  'shoulders',
  'skin',
  'stomach',
  'teeth',
  'tooth',
  'tongue',
  'voice',
]);

/**
 * Adjectives whose adverb form is identical to the adjective (flat adverbs),
 * or whose -ly form has a different meaning. Never rewrite these as adverbs.
 */
export const FLAT_ADVERBS: ReadonlySet<string> = new Set([
  'best',
  'better',
  'daily',
  'deep',
  'early',
  'enough',
  'far',
  'fast',
  'hard',
  'high',
  'hourly',
  'just',
  'late',
  'likely',
  'little',
  'long',
  'low',
  'monthly',
  'more',
  'most',
  'much',
  'near',
  'only',
  'quarterly',
  'right',
  'short',
  'still',
  'straight',
  'weekly',
  'well',
  'worst',
  'worse',
  'wrong',
  'yearly',
]);

/**
 * Adjectives that should not be converted to an adverb even when followed by
 * another adjective: colours, materials, determiners and quantity words.
 */
export const NON_ADVERBIAL_ADJECTIVES: ReadonlySet<string> = new Set([
  'anaerobic',
  'anabolic',
  'androgenic',
  'another',
  'any',
  'aerobic',
  'black',
  'blue',
  'brown',
  'certain',
  'cotton',
  'each',
  'entire',
  'every',
  'few',
  'former',
  'glass',
  'gold',
  'gray',
  'green',
  'grey',
  'iron',
  'latter',
  'leather',
  'many',
  'metal',
  'most',
  'much',
  'only',
  'orange',
  'other',
  'own',
  'paper',
  'pink',
  'plastic',
  'purple',
  'red',
  'same',
  'several',
  'silk',
  'silver',
  'some',
  'steel',
  'stone',
  'such',
  'that',
  'these',
  'this',
  'those',
  'various',
  'what',
  'which',
  'white',
  'whole',
  'wooden',
  'wool',
  'yellow',
]);

/** Proper names, products and acronyms that a dictionary will not know. */
export const PROPER_NOUN_ALLOWLIST: ReadonlySet<string> = new Set([
  'ai',
  'al',
  'api',
  'approx',
  'ca',
  'chatgpt',
  'claude',
  'copilot',
  'css',
  'dept',
  'dr',
  'eg',
  'eq',
  'etc',
  'et',
  'fig',
  'gpt',
  'html',
  'http',
  'https',
  'ie',
  'javascript',
  'jr',
  'json',
  'llm',
  'llms',
  'mr',
  'mrs',
  'ms',
  'openai',
  'prof',
  'python',
  'react',
  'ref',
  'sql',
  'sr',
  'st',
  'typescript',
  'ui',
  'url',
  'ux',
  'vs',
]);

/**
 * Data-driven collocations / lexical selections that are not catchable by
 * agreement or morphology. A single analyser applies the whole table.
 */
export const COLLOCATION_CORRECTIONS: ReadonlyArray<{
  id: string;
  ruleId: string;
  category: 'SPELL' | 'WORD';
  pattern: RegExp;
  replacement: string;
  confidence: number;
  rationale: string;
}> = Object.freeze([
  {
    id: 'BC-COLLOC-OPENAI-001',
    ruleId: 'BC-SPELL-OPENAI-001',
    category: 'SPELL',
    pattern: /\bOpen\s+AI\b/g,
    replacement: 'OpenAI',
    confidence: 0.99,
    rationale: 'The company name is written as one word: OpenAI.',
  },
  {
    id: 'BC-COLLOC-BODYBUILDER-001',
    ruleId: 'BC-SPELL-BODYBUILDER-001',
    category: 'SPELL',
    pattern: /\bbody\s+builders\b/gi,
    replacement: 'bodybuilders',
    confidence: 0.98,
    rationale: 'The closed compound "bodybuilders" is the standard spelling.',
  },
  {
    id: 'BC-COLLOC-BODYBUILDER-002',
    ruleId: 'BC-SPELL-BODYBUILDER-001',
    category: 'SPELL',
    pattern: /\bbody\s+builder\b/gi,
    replacement: 'bodybuilder',
    confidence: 0.98,
    rationale: 'The closed compound "bodybuilder" is the standard spelling.',
  },
  {
    id: 'BC-COLLOC-IMAGINATIVE-001',
    ruleId: 'BC-WORD-IMAGINATIVE-001',
    category: 'WORD',
    pattern: /\bimaginary\b(?=\s+facult(?:y|ies)\b)/gi,
    replacement: 'imaginative',
    confidence: 0.98,
    rationale: 'Faculties of imagination are "imaginative", not "imaginary" (unreal).',
  },
]);

export const MODALS: ReadonlySet<string> = new Set([
  'can',
  'could',
  'may',
  'might',
  'must',
  'ought',
  'shall',
  'should',
  'will',
  'would',
]);

export const AUXILIARIES: ReadonlySet<string> = new Set([
  'am',
  'are',
  'be',
  'been',
  'being',
  'did',
  'do',
  'does',
  'had',
  'has',
  'have',
  'is',
  'was',
  'were',
]);

export const SUBORDINATORS: ReadonlySet<string> = new Set([
  'after',
  'although',
  'as',
  'because',
  'before',
  'if',
  'once',
  'since',
  'though',
  'unless',
  'until',
  'when',
  'whenever',
  'where',
  'whereas',
  'wherever',
  'while',
]);

export const RELATIVE_PRONOUNS: ReadonlySet<string> = new Set([
  'that',
  'which',
  'who',
  'whom',
  'whose',
]);

/**
 * Adjective/verb -> preposition frames. These are lexical selections, not
 * sentence patterns: one table entry covers every sentence that uses the frame.
 */
export const PREPOSITION_FRAMES: ReadonlyArray<{
  id: string;
  pattern: RegExp;
  replacement: string;
  confidence: number;
  rationale: string;
}> = Object.freeze([
  {
    id: 'BC-PREP-INTERESTED-IN-001',
    pattern: /\b(interested)\s+(?:on|for)\b/gi,
    replacement: '$1 in',
    confidence: 0.98,
    rationale: 'The adjective "interested" selects the preposition "in".',
  },
  {
    id: 'BC-PREP-ARRIVE-AT-001',
    pattern: /\b(arrive[sd]?|arriving)\s+to\b/gi,
    replacement: '$1 at',
    confidence: 0.98,
    rationale: '"Arrive" selects "at" (a point) or "in" (a region), not "to".',
  },
  {
    id: 'BC-PREP-CAPABLE-OF-001',
    pattern: /\b(capable|incapable)\s+to\b/gi,
    replacement: '$1 of',
    confidence: 0.98,
    rationale: '"Capable"/"incapable" select "of" + gerund.',
  },
  {
    id: 'BC-PREP-MARRIED-TO-001',
    pattern: /\b(married)\s+with\b/gi,
    replacement: '$1 to',
    confidence: 0.98,
    rationale: '"Married" selects "to" for a spouse.',
  },
  {
    id: 'BC-PREP-AFRAID-OF-001',
    pattern: /\b(afraid)\s+(?:from|to)\b/gi,
    replacement: '$1 of',
    confidence: 0.98,
    rationale: '"Afraid" selects "of".',
  },
  {
    id: 'BC-PREP-GOOD-AT-001',
    pattern:
      /\b(good|bad|excellent|skilled|proficient)\s+in\s+([a-z]+ing|mathematics|maths|math|physics|chemistry|biology|science|history|geography|English|French|Arabic|Spanish|German|Italian|Chinese|Japanese|Russian|Portuguese|Turkish|literature|grammar|programming|coding|computing|economics|accounting|law|medicine|engineering|art|music|dance|sports?)\b/gi,
    replacement: '$1 at $2',
    confidence: 0.98,
    rationale: 'Ability is expressed with "good/bad/skilled at" + gerund or subject.',
  },
  {
    id: 'BC-PREP-EXPLAIN-TO-001',
    pattern: /\b(explain|explains|explained|explaining)\s+(me|him|her|us|them)\b/gi,
    replacement: '$1 to $2',
    confidence: 0.98,
    rationale: '"Explain" takes "to" before its indirect object.',
  },
]);

/** Verbs that trigger the mandative subjunctive ("suggest that he submit"). */
export const MANDATIVE_VERBS: ReadonlySet<string> = new Set([
  'advise',
  'advised',
  'ask',
  'asked',
  'command',
  'commanded',
  'demand',
  'demanded',
  'insist',
  'insisted',
  'mandate',
  'mandated',
  'order',
  'ordered',
  'prefer',
  'preferred',
  'propose',
  'proposed',
  'recommend',
  'recommended',
  'request',
  'requested',
  'require',
  'required',
  'suggest',
  'suggested',
  'urge',
  'urged',
]);

/** Adjectives that trigger the mandative subjunctive ("essential that he be"). */
export const MANDATIVE_ADJECTIVES: ReadonlySet<string> = new Set([
  'advisable',
  'better',
  'critical',
  'crucial',
  'desirable',
  'essential',
  'imperative',
  'important',
  'mandatory',
  'necessary',
  'obligatory',
  'preferable',
  'recommended',
  'required',
  'urgent',
  'vital',
]);

export function isMassNoun(word: string): boolean {
  return MASS_NOUNS.has(word.toLowerCase());
}

export function isFlatAdverb(word: string): boolean {
  return FLAT_ADVERBS.has(word.toLowerCase());
}

export function isNonAdverbialAdjective(word: string): boolean {
  return NON_ADVERBIAL_ADJECTIVES.has(word.toLowerCase());
}

export function isProperNounAllowlisted(word: string): boolean {
  const lower = word.toLowerCase();
  if (PROPER_NOUN_ALLOWLIST.has(lower)) return true;
  // Internal capitals (OpenAI, iPhone), all-caps acronyms, and alphanumerics.
  if (/[A-Z].*[A-Z]/.test(word)) return true;
  if (/^[A-Z]{2,}$/.test(word)) return true;
  if (/\d/.test(word)) return true;
  return false;
}


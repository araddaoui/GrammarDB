/**
 * L1-transfer broad-coverage families.
 *
 * Deterministic, surface-anchored detectors for high-frequency transfer errors
 * that the narrow regex pack misses (missing copulas, L1 age expressions,
 * postposed premodifiers, existential "it exists", wh-question inversion,
 * double modals/negation, valency and mass-noun frames). Each candidate carries
 * its own rule id so ownership, evidence, and lifecycle certification remain
 * per-rule and auditable. Protected spans are filtered by the caller.
 */
import { CorrectionCandidate } from './types';
import { isKnownWord } from './spellcheck';
import { baseToPastTense } from './danglingModifiers';
import { baseFromIrregular, presentVerbInfo, thirdPersonSingular } from './morphology';

const capitalize = (word: string): string =>
  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

const matchCase = (sample: string, target: string): string => {
  if (!sample) return target;
  if (sample === sample.toUpperCase() && /[A-Z]/.test(sample)) return target.toUpperCase();
  if (/^[A-Z]/.test(sample)) return capitalize(target);
  return target;
};

const emit = (
  out: CorrectionCandidate[],
  text: string,
  ruleId: string,
  start: number,
  end: number,
  replacement: string,
  category: string,
  rationale: string,
  confidence = 0.98
): void => {
  if (start < 0 || end <= start || end > text.length) return;
  const original = text.slice(start, end);
  if (!replacement || replacement === original) return;
  out.push({
    ruleId,
    start,
    end,
    original,
    replacement,
    confidence,
    category,
    rationale,
    provenance: 'IdiomOptima L1-transfer coverage family (src/engine/l1TransferCoverage.ts)',
  });
};

/** Sentence boundaries (including paragraph breaks) for local-context guards. */
function sentenceBounds(text: string): Array<{ start: number; end: number; text: string }> {
  const bounds: Array<{ start: number; end: number; text: string }> = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (/[.!?\n]/.test(text[i])) {
      const end = i + 1;
      if (text.slice(start, end).trim()) {
        bounds.push({ start, end, text: text.slice(start, end) });
      }
      start = end;
    }
  }
  if (text.slice(start).trim()) {
    bounds.push({ start, end: text.length, text: text.slice(start) });
  }
  return bounds;
}

function sentenceAt(bounds: Array<{ start: number; end: number; text: string }>, index: number) {
  return bounds.find((b) => index >= b.start && index < b.end);
}

const DAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday';
const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December';
const AGE_NUMBER =
  '(?:\\d+|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)(?:[-\\s]+(?:one|two|three|four|five|six|seven|eight|nine))?';
const AGE_SUBJECT =
  '(?:he|she|i|you|we|they|sister|brother|mother|father|friend|son|daughter|cousin|uncle|aunt|grandmother|grandfather|wife|husband|child|boy|girl|man|woman|teacher|student|professor|doctor|author|researcher|manager|colleague|neighbour|neighbor)';

export function analyzeL1TransferCandidates(text: string): CorrectionCandidate[] {
  const out: CorrectionCandidate[] = [];
  if (!text.trim()) return out;
  const bounds = sentenceBounds(text);

  // "The weather very hot" / "the students tired" -> insert the missing copula.
  const missingCopulaPredicates =
    'hot|cold|warm|cool|big|small|large|long|short|difficult|easy|important|interesting|beautiful|expensive|clean|dirty|tired|happy|sad|late|early|ready|clear|useful|old|new|good|bad|nice|tall|empty|full|broken|lost|missing|available|absent|present';
  const singularWeatherNouns =
    'weather|sky|room|house|car|food|coffee|water|exam|party|meeting|class|job|task|plan|idea|problem|answer|story|movie|book|day|night|life|building|office|library|garden';
  const pluralCopulaNouns =
    'students|teachers|children|friends|books|rooms|engineers|doctors|reports|files|doors|windows|cars|houses|papers|notes|pens|chairs|tables|exams|meetings|classrooms|buildings';
  const bareSingularCopula = new RegExp(
    `\\b(the|this|that|a|an|my|his|her|our|their|your|weather)\\s+(${singularWeatherNouns})\\s+(very|really|quite|too|so|not|extremely|absolutely|rather|fairly)\\s+(${missingCopulaPredicates})\\b`,
    'gi'
  );
  let match: RegExpExecArray | null;
  while ((match = bareSingularCopula.exec(text)) !== null) {
    if (match[1].toLowerCase() === 'weather' && match[2].toLowerCase() === 'weather') continue;
    const copula = /^(a|an)$/i.test(match[1]) ? 'is' : 'is';
    const replacement = `${match[1]} ${match[2]} ${copula} ${match[3]} ${match[4]}`;
    emit(
      out,
      text,
      'SYN-MISSING-COPULA-001',
      match.index,
      match.index + match[0].length,
      replacement,
      'SYN',
      'A predicative adjective requires a copula after its subject.'
    );
  }
  const barePluralCopula = new RegExp(
    `\\b(the|these|those|my|his|her|our|their|your|two|three|several|many|some)\\s+(${pluralCopulaNouns})\\s+(very|really|quite|too|so|not|extremely|absolutely|rather|fairly)?\\s*(${missingCopulaPredicates})\\b`,
    'gi'
  );
  while ((match = barePluralCopula.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 28), match.index);
    if (/\b(?:submitting|writing|reading|sending|checking|reviewing|preparing|handing|giving|taking|making|finding|keeping|holding|moving|using|printing|publishing|discussing|answering|entering|listening|looking|waiting|working|studying|teaching|speaking|answered|wrote|sent|submitted|finished|completed|submit|to\s+submit|answer|enter|listen|practise|practice|avoid|suggest|recommend|consider|deny|admit|risk|mind|enjoy)\s+$/i.test(before)) {
      continue;
    }
    const adverb = match[3] ? `${match[3]} ` : '';
    const replacement = `${match[1]} ${match[2]} are ${adverb}${match[4]}`;
    emit(
      out,
      text,
      'SYN-MISSING-COPULA-001',
      match.index,
      match.index + match[0].length,
      replacement,
      'SYN',
      'A plural predicative subject requires the copula "are".'
    );
  }

  // "I have twenty-five years" -> "I am twenty-five years old".
  const ageHave = new RegExp(
    `\\b(have|has|had)\\s+(${AGE_NUMBER})\\s+years\\b(?!\\s+(?:of|old|ago|remaining))`,
    'gi'
  );
  while ((match = ageHave.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 32), match.index);
    const subjectMatch = before.match(new RegExp(`\\b(${AGE_SUBJECT})\\s+$`, 'i'));
    if (!subjectMatch) continue;
    const subject = subjectMatch[1].toLowerCase();
    const copula =
      match[1].toLowerCase() === 'had'
        ? 'was'
        : subject === 'i'
          ? 'am'
          : ['you', 'we', 'they'].includes(subject)
            ? 'are'
            : 'is';
    emit(
      out,
      text,
      'VAL-AGE-001',
      match.index,
      match.index + match[0].length,
      `${matchCase(match[1], copula)} ${match[2]} years old`,
      'SYN',
      'Age is expressed with "be ... years old", not "have ... years".'
    );
  }

  // "and my sister have twenty" -> "and my sister is twenty" (elliptical age).
  const ageEllipsis = new RegExp(
    `\\b(have|has|had)\\s+(${AGE_NUMBER})\\b(?![\\s-]+(?:years?|months?|weeks?|days?|hours?|minutes?|of|old|ago|remaining|experience))`,
    'gi'
  );
  while ((match = ageEllipsis.exec(text)) !== null) {
    const sentence = sentenceAt(bounds, match.index);
    if (!sentence) continue;
    const prior = sentence.text.slice(0, match.index - sentence.start);
    if (!/\byears\b/i.test(prior)) continue;
    const before = text.slice(Math.max(0, match.index - 32), match.index);
    const subjectMatch = before.match(new RegExp(`\\b(${AGE_SUBJECT})\\s+$`, 'i'));
    if (!subjectMatch) continue;
    const subject = subjectMatch[1].toLowerCase();
    const copula =
      match[1].toLowerCase() === 'had'
        ? 'was'
        : subject === 'i'
          ? 'am'
          : ['you', 'we', 'they'].includes(subject)
            ? 'are'
            : 'is';
    emit(
      out,
      text,
      'VAL-AGE-ELLIPSIS-001',
      match.index,
      match.index + match[1].length,
      matchCase(match[1], copula),
      'SYN',
      'An elliptical age clause after "be ... years old" takes the copula, not "have".'
    );
  }

  // "We are Monday today" -> "It is Monday today".
  const dayCopula = new RegExp(`\\b(We|They|He|She)\\s+(are|is|was|were)\\s+(${DAYS})(\\s+today)?\\b`, 'gi');
  while ((match = dayCopula.exec(text)) !== null) {
    const copula = /was|were/i.test(match[2]) ? 'was' : 'is';
    emit(
      out,
      text,
      'PRON-IT-DAY-001',
      match.index,
      match.index + match[0].length,
      `It ${copula} ${match[3]}${match[4] ?? ''}`,
      'PRON',
      'Days of the week take the non-referential subject "it": "It is Monday".'
    );
  }

  // "a house big near a river beautiful" -> "a big house near a beautiful river".
  const PREMODIFIER_ADJECTIVES = new Set([
    'big', 'small', 'large', 'beautiful', 'ugly', 'old', 'new', 'expensive', 'cheap',
    'important', 'interesting', 'difficult', 'easy', 'clean', 'dirty', 'red', 'blue',
    'green', 'black', 'white', 'good', 'bad', 'nice', 'tall', 'wide', 'narrow',
    'modern', 'ancient', 'famous', 'useful', 'very', 'really', 'quite', 'too', 'so',
    'rather', 'fairly', 'extremely', 'absolutely', 'more', 'most', 'less', 'least',
    'also', 'even', 'still', 'just', 'only', 'almost', 'always', 'never', 'often',
    'usually', 'long', 'short', 'high', 'low', 'strong', 'weak', 'poor', 'rich',
  ]);
  const postposedAdjective =
    /\b(a|an)\s+([a-z]+)\s+(big|small|large|beautiful|ugly|old|new|expensive|cheap|important|interesting|difficult|easy|clean|dirty|red|blue|green|black|white|good|bad|nice|tall|wide|narrow|modern|ancient|famous|useful)\b/gi;
  // A predeterminer before the article ("a such good idea") is a "such a"
  // ordering issue, never a postposed adjective to reorder.
  const PREDETERMINER_NOUNS = new Set(['such', 'what', 'quite', 'rather']);
  while ((match = postposedAdjective.exec(text)) !== null) {
    const noun = match[2].toLowerCase();
    const adjective = match[3].toLowerCase();
    if (
      PREDETERMINER_NOUNS.has(noun) ||
      PREMODIFIER_ADJECTIVES.has(noun) ||
      !isKnownWord(noun) ||
      !isKnownWord(adjective)
    ) continue;
    if (noun === adjective) continue;
    // Skip established noun phrases where the second word is a postmodifier.
    if (['good', 'bad', 'nice', 'old', 'new'].includes(adjective) && /^\s+(?:at|for|of|to|with)\b/i.test(text.slice(match.index + match[0].length))) {
      continue;
    }
    emit(
      out,
      text,
      'ADJ-PRE-MODIFIER-ORDER-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${matchCase(match[3], adjective)} ${matchCase(match[2], noun)}`,
      'ADV',
      'English attributive adjectives precede their head noun.'
    );
  }

  // "need the patience and the education" -> "need patience and education".
  const GENERIC_NOUNS =
    'patience|education|knowledge|experience|money|time|sleep|food|water|music|art|freedom|justice|happiness|health|success|advice|information|research|practice|training|discipline|courage|wisdom|power|respect|love|trust|help';
  for (const sentence of bounds) {
    if (!/\b(?:need|needs|want|wants|require|requires|value|values|lack|lacks)\s+(?:the\s+)?(?:patience|education|knowledge|experience)/i.test(sentence.text)) continue;
    const genericThe = new RegExp(
      `\\bthe\\s+(${GENERIC_NOUNS})\\b(?!\\s+(?:of|that|which|who|I|you|he|she|we|they|this|these|from|in|at|on|for)\\b)`,
      'gi'
    );
    let g: RegExpExecArray | null;
    while ((g = genericThe.exec(sentence.text)) !== null) {
      emit(
        out,
        text,
        'ART-GENERIC-ZERO-001',
        sentence.start + g.index,
        sentence.start + g.index + g[0].length,
        g[1],
        'ART',
        'Abstract mass nouns in a generic statement take no definite article.'
      );
    }
  }

  // "entered in the room" -> "entered the room".
  const enteredIn =
    /\b(entered|enter|enters|entering)\s+in\s+(the|a|an|my|his|her|our|their)\s+(room|house|building|office|classroom|hall|library|laboratory|lab|garden|yard|store|shop|car|city|town|village)\b/gi;
  while ((match = enteredIn.exec(text)) !== null) {
    emit(
      out,
      text,
      'PREP-TRANS-ENTER-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} ${match[3]}`,
      'PREP',
      'The transitive verb "enter" takes a direct location object, not "in".'
    );
  }

  // "answered to the question" -> "answered the question".
  const answeredTo =
    /\b(answered|answer|answers|answering)\s+to\s+(the|a|an|my|his|her|our|their)\s+(question|questions|email|letter|call|phone|message|inquiry|request)\b/gi;
  while ((match = answeredTo.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 28), match.index);
    // "The answer to the question" is a noun phrase, not a verb clause.
    if (match[1].toLowerCase() === 'answer' && !/\b(?:i|you|we|they|he|she)\s+$/i.test(before)) {
      continue;
    }
    emit(
      out,
      text,
      'PREP-TRANS-ANSWER-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} ${match[3]}`,
      'PREP',
      'The transitive verb "answer" takes a direct object, not "to".'
    );
  }

  // "explained me the rule and told that I should" -> "told me that I should".
  const toldThat = /\b(told|tell|tells)\s+(that|how|why|where|when|what|who)\b/gi;
  while ((match = toldThat.exec(text)) !== null) {
    const sentence = sentenceAt(bounds, match.index);
    if (!sentence || !/\b(?:explained|gave|showed|sent|told)\s+me\b/i.test(sentence.text)) continue;
    emit(
      out,
      text,
      'VAL-TELL-OBJECT-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} me ${match[2]}`,
      'SYN',
      'A personal object of "tell" is licensed by the preceding "explained me" frame.'
    );
  }

  // "It exists many reasons, and have several solutions" -> existential "there are".
  const itExists =
    /\bIt\s+exists\s+(many|several|numerous|some|few)\s+([a-z]+)\b/gi;
  while ((match = itExists.exec(text)) !== null) {
    emit(
      out,
      text,
      'SYN-EXISTENTIAL-IT-001',
      match.index,
      match.index + match[0].length,
      `There are ${match[1]} ${match[2]}`,
      'SYN',
      'Existential clauses use expletive "there are", not "It exists".'
    );
  }
  for (const sentence of bounds) {
    if (!/\b(?:It\s+exists|there\s+are)\b/i.test(sentence.text)) continue;
    const andHave = /\band\s+have\s+(many|several|numerous|some|few)\s+([a-z]+)\b/gi;
    let h: RegExpExecArray | null;
    while ((h = andHave.exec(sentence.text)) !== null) {
      emit(
        out,
        text,
        'SYN-EXISTENTIAL-IT-001',
        sentence.start + h.index,
        sentence.start + h.index + h[0].length,
        `and there are ${h[1]} ${h[2]}`,
        'SYN',
        'A coordinated existential clause requires its own expletive "there are".'
      );
    }
  }

  // "I am not sure to understand" -> "I am not sure I understand".
  const sureTo = /\bI\s+(am|was)\s+not\s+sure\s+to\s+([a-z]+)\b/gi;
  while ((match = sureTo.exec(text)) !== null) {
    emit(
      out,
      text,
      'SYN-SURE-INFINITIVE-001',
      match.index,
      match.index + match[0].length,
      `I ${match[1]} not sure I ${match[2]}`,
      'SYN',
      'Uncertainty about one’s own understanding takes a finite clause: "I am not sure I understand".'
    );
  }

  // "Yesterday we ... are staying there two hours" -> "stayed there for two hours".
  const stayingFor = /\b(am|is|are|was|were)\s+staying\s+(there|here|at\s+[a-z]+|in\s+[a-z]+)\s+(\d+|a|an|two|three|four|five|six|seven|eight|nine|ten)\s+(minutes?|hours?|days?|weeks?|months?|years?)\b/gi;
  while ((match = stayingFor.exec(text)) !== null) {
    const sentence = sentenceAt(bounds, match.index);
    if (!sentence || !/\b(?:yesterday|last\s+\w+|ago|visited|arrived|stayed|spent)\b/i.test(sentence.text)) continue;
    emit(
      out,
      text,
      'TNS-PAST-DURATION-001',
      match.index,
      match.index + match[0].length,
      `stayed ${match[2]} for ${match[3]} ${match[4]}`,
      'TNS',
      'A completed past visit with a duration takes the simple past and "for".'
    );
  }

  // "interested to learn more" -> "interested in learning more".
  const interestedTo = /\binterested\s+to\s+([a-z]+)\b/gi;
  while ((match = interestedTo.exec(text)) !== null) {
    const base = match[1].toLowerCase();
    if (!isKnownWord(base)) continue;
    const gerund =
      base.endsWith('e') && !/ee|ye|oe$/.test(base)
        ? `${base.slice(0, -1)}ing`
        : /[^aeiou][aeiou][^aeiouwxy]$/.test(base)
          ? `${base}${base.slice(-1)}ing`
          : `${base}ing`;
    emit(
      out,
      text,
      'VAL-INTERESTED-IN-GERUND-001',
      match.index,
      match.index + match[0].length,
      `interested in ${matchCase(match[1], gerund)}`,
      'PREP',
      '"Interested" takes "in" with a gerund complement.'
    );
  }

  // "in Monday" -> "on Monday"; "at 15 March" -> "on 15 March"; "at the morning" -> "in the morning".
  const inDay = new RegExp(`\\bin\\s+(${DAYS})\\b(?=\\s+(?:at|in|on|and|but|,|\\.|$))`, 'gi');
  while ((match = inDay.exec(text)) !== null) {
    emit(
      out,
      text,
      'PREP-TIME-ON-DAY-001',
      match.index,
      match.index + match[0].length,
      `on ${capitalize(match[1])}`,
      'PREP',
      'Days of the week take the preposition "on".'
    );
  }
  const atMorning = /\bat\s+(the)\s+(morning|afternoon|evening)\b/gi;
  while ((match = atMorning.exec(text)) !== null) {
    emit(
      out,
      text,
      'PREP-TIME-IN-MORNING-001',
      match.index,
      match.index + match[0].length,
      `in ${match[1]} ${match[2]}`,
      'PREP',
      'Part-of-day nouns take "in the", not "at the".'
    );
  }
  const atDayMonth = new RegExp(`\\b(at|in)\\s+(\\d{1,2})\\s+(${MONTHS})\\b`, 'gi');
  while ((match = atDayMonth.exec(text)) !== null) {
    emit(
      out,
      text,
      'PREP-TIME-MONTH-DAY-001',
      match.index,
      match.index + match[0].length,
      `on ${match[2]} ${capitalize(match[3])}`,
      'PREP',
      'A specific calendar date takes "on": "on 15 March".'
    );
  }

  // "What you want to study" -> "What do you want to study".
  const whDo =
    /\b(What)\s+(you|he|she|they|we)\s+(want|need|like|study|do|have|think|know|mean|say|read|write|see|prefer|wish)\b/gi;
  while ((match = whDo.exec(text)) !== null) {
    if (!isSentenceInitialQuestion(text, match.index)) continue;
    emit(
      out,
      text,
      'SYN-WH-QUESTION-DO-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} do ${match[2]} ${match[3]}`,
      'SYN',
      'A present-tense wh-question with a lexical verb requires do-support.'
    );
  }

  // "where you will live?" -> "where will you live?".
  const whInvert =
    /\b(what|where|when|how|why|who)\s+(you|he|she|they|we|I)\s+(will|would|can|could|should|must|may|might|is|are|was|were|do|does|did|has|have|had)\s+([a-z]+)\b/gi;
  while ((match = whInvert.exec(text)) !== null) {
    if (!isQuestionClause(text, match.index)) continue;
    const before = text.slice(Math.max(0, match.index - 40), match.index);
    if (/\b(?:asked|wondered|know|told|said)\s+$/i.test(before)) continue;
    const replacement = `${match[1]} ${match[3]} ${match[2]} ${match[4]}`;
    emit(
      out,
      text,
      'SYN-WH-QUESTION-INVERSION-001',
      match.index,
      match.index + match[0].length,
      replacement,
      'SYN',
      'A direct wh-question inverts the subject and auxiliary.'
    );
  }

  // "He doesn't can drive" -> "He can't drive"; "nobody don't know why" -> "nobody knows why".
  const doubleModal =
    /\b(doesn't|does\s+not|don't|do\s+not|didn't|did\s+not)\s+(can|could|may|might|must|should|ought)\b/gi;
  while ((match = doubleModal.exec(text)) !== null) {
    const neg = match[1].toLowerCase();
    const modal = match[2].toLowerCase();
    const replacement =
      neg.startsWith('did')
        ? `${modal === 'can' ? 'could' : modal} not`
        : modal === 'can'
          ? "can't"
          : `${modal} not`;
    emit(
      out,
      text,
      'MODAL-DO-CAN-001',
      match.index,
      match.index + match[0].length,
      matchCase(match[1], replacement),
      'MODAL',
      'Do-support is ungrammatical before a modal auxiliary.'
    );
  }

  const negativeConcord =
    /\b(nobody|no\s+one|nothing|none)\s+(don't|do\s+not|doesn't|does\s+not|didn't|did\s+not)\s+([a-z]+)\b/gi;
  while ((match = negativeConcord.exec(text)) !== null) {
    const aux = match[2].toLowerCase();
    const verb = match[3].toLowerCase();
    const base = baseFromIrregular(verb) ?? (presentVerbInfo(verb)?.base ?? verb);
    const inflected = aux.startsWith('did')
      ? baseToPastTense(base)
      : thirdPersonSingular(base);
    if (!inflected || inflected === verb) continue;
    emit(
      out,
      text,
      'AGR-NEG-NOBODY-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${matchCase(match[3], inflected)}`,
      'AGR',
      'A negative subject already carries the clause negation; the verb takes ordinary agreement.'
    );
  }

  // "My friend and me are studying" -> "My friend and I are studying".
  const SUBJECT_PRONOUNS: Record<string, string> = {
    me: 'I',
    him: 'he',
    her: 'she',
    us: 'we',
    them: 'they',
  };
  const coordSubject =
    /\b(my|his|her|our|their|your)\s+([a-z]+)\s+and\s+(me|him|her|us|them)\s+(am|is|are|was|were|has|have|had|do|does|did|will|would|can|could|should|must|study|studies|studied|work|works|worked|go|goes|went|live|lives|lived|play|plays|played|sit|sits|sat|stand|stands|stood|read|reads|write|writes|talk|talks)\b/gi;
  while ((match = coordSubject.exec(text)) !== null) {
    const pron = match[3].toLowerCase();
    const replacement = `${match[1]} ${match[2]} and ${SUBJECT_PRONOUNS[pron]} ${match[4]}`;
    emit(
      out,
      text,
      'PRON-SUBJ-COORD-001',
      match.index,
      match.index + match[0].length,
      replacement,
      'PRON',
      'A coordinated subject takes the subject-case pronoun.'
    );
  }

  // "gave to us many homeworks" -> "gave us ...".
  const dativeTo =
    /\b(gave|give|gives|send|sent|show|showed|lend|lent|offer|offered)\s+to\s+(me|him|her|us|them|you)\b/gi;
  while ((match = dativeTo.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 24), match.index);
    if (/\b(?:was|were|is|are|been|being|be|got|gets)\s+$/i.test(before)) continue;
    emit(
      out,
      text,
      'PREP-DATIVE-GIVE-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]}`,
      'PREP',
      'Double-object dative constructions do not insert "to" before the recipient.'
    );
  }

  // "many homeworks" -> "a lot of homework"; "do them" -> "do it" in the same sentence.
  const homeworkPlural = /\b(many|several|some|few|much)\s+homeworks\b/gi;
  while ((match = homeworkPlural.exec(text)) !== null) {
    emit(
      out,
      text,
      'NOUN-MASS-HOMEWORK-001',
      match.index,
      match.index + match[0].length,
      'a lot of homework',
      'NUM',
      '"Homework" is uncountable and takes no plural -s.'
    );
  }
  const bareHomeworks = /\bhomeworks\b/gi;
  while ((match = bareHomeworks.exec(text)) !== null) {
    if (/\b(?:many|several|some|few|much)\s+$/i.test(text.slice(Math.max(0, match.index - 16), match.index))) continue;
    emit(
      out,
      text,
      'NOUN-MASS-HOMEWORK-001',
      match.index,
      match.index + match[0].length,
      'homework',
      'NUM',
      '"Homework" is uncountable and takes no plural -s.'
    );
  }
  for (const sentence of bounds) {
    if (!/\bhomework\b/i.test(sentence.text) || /\b(?:assignments|tasks|exercises|questions|problems|papers)\b/i.test(sentence.text)) continue;
    const themDo = /\bdo\s+them\b/gi;
    let t: RegExpExecArray | null;
    while ((t = themDo.exec(sentence.text)) !== null) {
      emit(
        out,
        text,
        'PRON-HOMEWORK-IT-001',
        sentence.start + t.index + 3,
        sentence.start + t.index + 7,
        'it',
        'PRON',
        'Uncountable "homework" takes the singular object pronoun "it".'
      );
    }
  }

  // "must do it/them until Friday" -> "by Friday".
  const untilDeadline =
    /\b(?:must|should|will|have\s+to|need\s+to)\s+do\s+(?:it|them|the\s+[a-z]+)\s+until\s+(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December))\b/gi;
  while ((match = untilDeadline.exec(text)) !== null) {
    const deadline = match[0].slice(match[0].lastIndexOf('until ') + 6);
    const untilStart = match.index + match[0].lastIndexOf('until ');
    emit(
      out,
      text,
      'PREP-UNTIL-BY-001',
      untilStart,
      untilStart + 6 + deadline.length,
      `by ${deadline}`,
      'PREP',
      'A completion deadline takes "by", not "until".'
    );
  }

  // "I am very interesting in it" -> "I am very interested in it".
  const interestingIn =
    /\b(I|he|she|you|we|they)\s+(am|is|are|was|were)\s+(very|really|quite|too|so|not|extremely)\s+interesting\s+in\b/gi;
  while ((match = interestingIn.exec(text)) !== null) {
    emit(
      out,
      text,
      'ADJ-INTERESTED-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} ${match[3]} interested in`,
      'ADV',
      'A person who feels interest is "interested in", not "interesting in".'
    );
  }

  // "more intelligent that her brother" -> "than her brother".
  const comparativeThat =
    /\b(more|less|fewer|better|worse|older|younger|taller|shorter|bigger|smaller|faster|slower|stronger|weaker|richer|poorer|higher|lower|longer|closer|further|farther|greater|earlier|later)\s+([a-z]+)\s+that\b/gi;
  while ((match = comparativeThat.exec(text)) !== null) {
    const adjective = match[2].toLowerCase();
    if (
      !isKnownWord(adjective) ||
      ['than', 'as', 'that', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be'].includes(
        adjective
      )
    ) {
      continue;
    }
    emit(
      out,
      text,
      'DET-THAN-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} than`,
      'AGR',
      'A comparative adjective takes "than", not the complementizer "that".'
    );
  }

  // "the more tall in the family" -> "the tallest in the family".
  const theMoreSuperlative =
    /\bthe\s+more\s+([a-z]+)\s+in\s+(the|a|an)\s+([a-z]+)\b/gi;
  while ((match = theMoreSuperlative.exec(text)) !== null) {
    const adj = match[1].toLowerCase();
    if (!isKnownWord(adj)) continue;
    const superlative = /[^aeiou]y$/.test(adj)
      ? `${adj.slice(0, -1)}iest`
      : /e$/.test(adj)
        ? `${adj}st`
        : /([bdfglmnprt])([aeiou])([bdfglmnprt])$/.test(adj)
          ? `${adj}${adj.slice(-1)}est`
          : `${adj}est`;
    emit(
      out,
      text,
      'ADJ-SUPERLATIVE-MORE-001',
      match.index,
      match.index + match[0].length,
      `the ${matchCase(match[1], superlative)} in ${match[2]} ${match[3]}`,
      'ADV',
      'A comparison over a group takes the superlative: "the tallest in the family".'
    );
  }

  // "advised me stop drinking" -> "advised me to stop drinking".
  const adviseTo =
    /\b(advised|advise|advises|advising|allowed|allow|permits|permitted|warned|reminded|encouraged|instructed|ordered)\s+(?!to\b)(me|him|her|us|them|you|[a-z]+)\s+(stop|start|begin|continue|finish|take|give|make|do|go|come|leave|wait|try|learn|study|work|read|write|call|send|buy|pay|sit|stand|drink|smoke|eat|sleep|drive|walk|run|open|close|look|listen|speak|ask|help|check|review|submit|sign|attend|visit|meet|use|change|fix|remove|keep|let|put|bring|hold|turn|move|lift|drop|break|build|clean|wash|cook)\b/gi;
  while ((match = adviseTo.exec(text)) !== null) {
    emit(
      out,
      text,
      'VAL-ADVISE-TO-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]} to ${match[3]}`,
      'SYN',
      '"Advise" takes a to-infinitive complement: "advised me to stop".'
    );
  }

  return out;
}

function isSentenceInitialQuestion(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 40), index);
  if (!/(?:^|[.!?]\s+|;\s+)\s*$/.test(before) && !/[,]\s+and\s+$/i.test(before)) return false;
  return isQuestionClause(text, index);
}

function isQuestionClause(text: string, index: number): boolean {
  const after = text.slice(index);
  const terminator = after.search(/[.!?\n]/);
  const segment = terminator === -1 ? after : after.slice(0, terminator + 1);
  return segment.includes('?');
}

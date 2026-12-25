/**
 * Complex agreement, embedded inversion, and morphology coverage families.
 *
 * Deterministic, surface-anchored detectors for structures that the narrow
 * regex pack and previous analyser waves miss: "one of the ... who",
 * "the only one ... who", fraction/partitive concord, embedded-question word
 * order, double auxiliaries, stative "having", phrasal-verb pronouns,
 * comparative ellipsis, parallel coordinations, and "whoever" agreement.
 * Protected spans are filtered by the caller.
 */
import { CorrectionCandidate } from './types';
import { baseFromGerund, isCountPlural, thirdPersonSingular } from './morphology';
import { baseToPastTense } from './danglingModifiers';
import { IRREGULAR_VERBS } from '../data/irregularVerbs';

const IRREGULAR_PAST = new Map<string, string>(
  IRREGULAR_VERBS.map((v) => [v.v1.toLowerCase(), v.v2.toLowerCase()])
);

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
    provenance: 'IdiomOptima complex-agreement coverage family (src/engine/complexAgreementCoverage.ts)',
  });
};

const MASS_NOUNS =
  'information|equipment|research|advice|knowledge|furniture|luggage|baggage|homework|evidence|news|water|money|time|music|health|education|patience|progress|traffic|weather|work';

export function analyzeComplexAgreementCandidates(text: string): CorrectionCandidate[] {
  const out: CorrectionCandidate[] = [];
  if (!text.trim()) return out;
  let match: RegExpExecArray | null;

  // "one of the researchers who was cited" -> "who were cited".
  const oneOfRelPlural =
    /\bone of the ([a-z]+s)\s+who\s+(was|is|has)\b/gi;
  while ((match = oneOfRelPlural.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 12), match.index);
    if (/\bonly\s+$/i.test(before)) continue;
    if (!isCountPlural(match[1].toLowerCase())) continue;
    const verb = match[2].toLowerCase();
    const plural = { was: 'were', is: 'are', has: 'have' }[verb]!;
    const start = match.index + match[0].lastIndexOf('who');
    emit(
      out,
      text,
      'AGR-ONE-OF-REL-PLURAL-001',
      start,
      match.index + match[0].length,
      `who ${matchCase(match[2], plural)}`,
      'AGR',
      'In "one of the <plural> who", the relative clause modifies the plural noun.'
    );
  }

  // "the only one of them who have published" -> "who has published".
  const onlyOneRelSing =
    /\bthe only one of (?:them|us|the [a-z]+s)\s+(who|that)\s+(have|are|were)\b/gi;
  while ((match = onlyOneRelSing.exec(text)) !== null) {
    const verb = match[2].toLowerCase();
    const singular = { have: 'has', are: 'is', were: 'was' }[verb]!;
    const rel = match[1];
    const start = match.index + match[0].lastIndexOf(rel);
    emit(
      out,
      text,
      'AGR-ONLY-ONE-OF-REL-SING-001',
      start,
      match.index + match[0].length,
      `${rel} ${matchCase(match[2], singular)}`,
      'AGR',
      'In "the only one of them who", the relative clause modifies the singular head "one".'
    );
  }

  // "Two-thirds of the participants was" -> "were".
  const fractionPlural =
    /\b(two-thirds|one-third|three-quarters|one-quarter|half|most|some|all|none)\s+of the ([a-z]+s)\s+(was|is|has)\b/gi;
  while ((match = fractionPlural.exec(text)) !== null) {
    if (!isCountPlural(match[2].toLowerCase())) continue;
    const verb = match[3].toLowerCase();
    const plural = { was: 'were', is: 'are', has: 'have' }[verb]!;
    emit(
      out,
      text,
      'AGR-PARTITIVE-NUMBER-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} of the ${match[2]} ${matchCase(match[3], plural)}`,
      'AGR',
      'A fraction or quantifier of plural count nouns takes a plural verb.'
    );
  }

  // "Some of the information are" / "a lot of the equipment are" -> singular.
  const partitiveMass = new RegExp(
    `\\b((?:some|a lot of|lots of|plenty of|much|most|all|half of|part of)\\s+(?:of\\s+)?the\\s+(${MASS_NOUNS}))\\s+(are|were|have)\\b`,
    'gi'
  );
  while ((match = partitiveMass.exec(text)) !== null) {
    const verb = match[3].toLowerCase();
    const singular = { are: 'is', were: 'was', have: 'has' }[verb]!;
    emit(
      out,
      text,
      'AGR-PARTITIVE-MASS-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${matchCase(match[3], singular)}`,
      'AGR',
      'Partitive expressions over uncountable nouns take a singular verb.'
    );
  }

  // "He asked if could I help" -> "He asked if I could help".
  const EMBED_SUBJECT = '(?:I|you|he|she|we|they|it|the\\s+[a-z]+|[A-Z][a-z]+|nobody|somebody|everyone)';
  const embeddedModal = new RegExp(
    `\\b(if|whether)\\s+(could|can|would|will|should|might|may|must|had|has|have)\\s+(${EMBED_SUBJECT})\\b`,
    'gi'
  );
  while ((match = embeddedModal.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 36), match.index);
    if (!/\b(?:asked|ask|wondered|wonder|know|knew|told|said|tell|say|doubted|not sure)\b/i.test(before)) {
      continue;
    }
    emit(
      out,
      text,
      'EMBED-QUESTION-MODAL-ORDER-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[3]} ${match[2]}`,
      'SYN',
      'An embedded question uses declarative subject-before-auxiliary order.'
    );
  }

  // "she wondered whether did they agree" -> "whether they agreed".
  const embeddedDo = new RegExp(
    `\\b(whether|if)\\s+(did|do|does)\\s+(${EMBED_SUBJECT})\\s+([a-z]+)\\b`,
    'gi'
  );
  while ((match = embeddedDo.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 36), match.index);
    if (!/\b(?:asked|ask|wondered|wonder|know|knew|told|said|tell|say|doubted|not sure)\b/i.test(before)) {
      continue;
    }
    const aux = match[2].toLowerCase();
    const subject = match[3].toLowerCase();
    const verb = match[4].toLowerCase();
    const singularSubject =
      ['he', 'she', 'it'].includes(subject) ||
      /^(?:the|a|an)\s+[a-z]+$/.test(subject) ||
      /^[A-Z][a-z]+$/.test(subject) ||
      ['nobody', 'somebody', 'everyone'].includes(subject);
    const inflected =
      aux === 'did'
        ? (IRREGULAR_PAST.get(verb) ?? baseToPastTense(verb))
        : aux === 'does' || singularSubject
          ? thirdPersonSingular(verb)
          : verb;
    if (!inflected) continue;
    emit(
      out,
      text,
      'EMBED-QUESTION-DO-DROP-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[3]} ${matchCase(match[4], inflected)}`,
      'SYN',
      'An embedded wh-/whether-question does not invert with do-support.'
    );
  }

  // "had of known" -> "had known".
  const auxOf = /\b(had|have|has)\s+of\s+([a-z]+)\b/gi;
  while ((match = auxOf.exec(text)) !== null) {
    const participle = match[2].toLowerCase();
    if (!/^(?:been|known|seen|done|gone|come|taken|written|found|made|said|thought|given|known|left|felt|told|become|shown|heard|read|held|kept|brought|bought|paid|sent|built|spent|lost|won|begun|broken|chosen|driven|eaten|fallen|forgotten|gotten|grown|hidden|led|meant|met|put|run|set|shut|sung|sunk|spoken|stood|swum|taught|torn|understood|worn|wrote|had|could|would|should|might|must|to)$/.test(participle) && !/[a-z]+ed$/.test(participle)) {
      continue;
    }
    emit(
      out,
      text,
      'TNS-AUX-OF-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]}`,
      'TNS',
      'The perfect auxiliary takes the past participle directly, never "of".'
    );
  }

  // "He laid down" -> "He lay down" (past of intransitive "lie").
  const liePast =
    /\b(He|She|I|We|They|You|[A-Z][a-z]+)\s+laid\s+(down|on (?:the|his|her|my)|in (?:the|his|her|my)|there|here)\b/g;
  while ((match = liePast.exec(text)) !== null) {
    emit(
      out,
      text,
      'TNS-LIE-LAY-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} lay ${match[2]}`,
      'TNS',
      'The past tense of intransitive "lie" (recline) is "lay", not "laid".'
    );
  }

  // "have laid there since" -> "have lain there since".
  const liePerfect =
    /\b(have|has|had)\s+laid\s+(there|here|down|on (?:the|his|her|my)|in (?:the|his|her|my))\b/gi;
  while ((match = liePerfect.exec(text)) !== null) {
    emit(
      out,
      text,
      'TNS-LIE-LAIN-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} lain ${match[2]}`,
      'TNS',
      'The past participle of intransitive "lie" is "lain", not "laid".'
    );
  }

  // "was been conducted" -> "was conducted".
  const doubleBe =
    /\b(was|were|is|are)\s+been\s+([a-z]+(?:ed|en)?|conducted|built|made|done|written|published|sent|given|taken|found|held|kept|shown|known)\b/gi;
  while ((match = doubleBe.exec(text)) !== null) {
    emit(
      out,
      text,
      'TNS-AUX-DOUBLE-BE-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[2]}`,
      'TNS',
      'A simple passive takes a single form of "be", not "be been".'
    );
  }

  // "are consisted of" -> "consist of".
  const consistPassive = /\b(is|are|was|were|am|been|being|be)\s+consisted\s+of\b/gi;
  while ((match = consistPassive.exec(text)) !== null) {
    const aux = match[1].toLowerCase();
    const verb = ['is', 'was'].includes(aux)
      ? aux === 'was' ? 'consisted' : 'consists'
      : ['were'].includes(aux) ? 'consisted' : 'consist';
    emit(
      out,
      text,
      'SYN-CONSIST-ACTIVE-001',
      match.index,
      match.index + match[0].length,
      `${verb} of`,
      'SYN',
      '"Consist of" is intransitive and never takes the passive auxiliary "be".'
    );
  }

  // "she is having a car" -> "she has a car" (stative possession only).
  const stativeHaving = /\b(i|you|we|they|he|she|it)\s+(am|is|are)\s+having\s+(a|an|the|my|his|her|our|their|two|three)\s+([a-z]+)\b/gi;
  while ((match = stativeHaving.exec(text)) !== null) {
    const noun = match[4].toLowerCase();
    if (!/^(?:car|cars|house|houses|apartment|flat|book|books|phone|bike|bicycle|dog|cat|job|account|computer|office|property|home|key|keys|watch|horse|land|farm|table|chair|desk|laptop)\b/.test(noun)) {
      continue;
    }
    const pronoun = match[1].toLowerCase();
    const present = ['he', 'she', 'it'].includes(pronoun) ? 'has' : 'have';
    emit(
      out,
      text,
      'TNS-STATIVE-HAVE-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${present} ${match[3]} ${match[4]}`,
      'TNS',
      'Possessive "have" is stative and takes the simple present, not the progressive.'
    );
  }

  // "carried out it" / "picked up it" -> pronoun between verb and particle.
  const phrasalPronoun =
    /\b(carried|picked|turned|put|took|gave|handed|threw|set|wore|tried|called|checked|filled|fixed|brought|kept|left|let|sent|shut|switched|tore|wrote|move|moved|hold|held)\s+(out|up|off|on|down|away|back|in|over|through|aside|apart|together)\s+(it|them|him|her|us|me|you)\b/gi;
  while ((match = phrasalPronoun.exec(text)) !== null) {
    emit(
      out,
      text,
      'PRON-PHRASAL-OBJECT-001',
      match.index,
      match.index + match[0].length,
      `${match[1]} ${match[3]} ${match[2]}`,
      'SYN',
      'A pronoun object of a separable phrasal verb goes between the verb and its particle.'
    );
  }

  // "The climate of Tunisia is hotter than Wyoming" -> "than that of Wyoming".
  const ellipticComparison =
    /\b(?:climate|weather|grammar|size|population|economy|history|literature|culture|language|price|cost|level|rate|density|quality|structure|system)\s+of\s+([a-z]+|[A-Z][a-z]+)\b[^.;]*?\b(hotter|colder|warmer|cooler|bigger|smaller|larger|harder|easier|higher|lower|older|newer|better|worse|stronger|weaker|more\s+[a-z]+|less\s+[a-z]+)\s+than\s+(the\s+[a-z]+|[A-Z][a-z]+)\b/g;
  for (const m of text.matchAll(ellipticComparison)) {
    const source = m[1].toLowerCase();
    const compared = m[3].toLowerCase();
    if (source === compared) continue;
    const thanStart = m.index + m[0].lastIndexOf('than');
    const comparedStart = thanStart + 5;
    emit(
      out,
      text,
      'DET-COMPARE-OF-001',
      thanStart,
      comparedStart + m[3].length,
      `than that of ${m[3]}`,
      'SYN',
      'Compare like with like using "that of" for the second noun phrase.'
    );
  }

  // "aims to describe ..., analysing ..., and to suggest" -> "to analyse".
  const parallelToInfinitive =
    /\bto\s+([a-z]+)\s+([^,.;]+),\s+([a-z]+ing)\s+([^,.;]+),\s+and\s+to\s+([a-z]+)\b/gi;
  while ((match = parallelToInfinitive.exec(text)) !== null) {
    const gerundStart = match.index + match[0].indexOf(match[3], match[0].indexOf(', ') + 2);
    const gerundSpan = `${match[3]} ${match[4]}`;
    const base = baseFromGerund(match[3].toLowerCase());
    if (!base) continue;
    emit(
      out,
      text,
      'SYN-PARALLEL-TO-INF-001',
      gerundStart,
      gerundStart + gerundSpan.length,
      `to ${matchCase(match[3], base)} ${match[4]}`,
      'SYN',
      'Coordinated complements of "aim to" take parallel to-infinitives.'
    );
  }

  // "is intelligent, hard-working, and has a lot of ambition" -> "and ambitious".
  const ADJECTIVE_FROM_NOUN: Record<string, string> = {
    ambition: 'ambitious',
    courage: 'courageous',
    patience: 'patient',
    wisdom: 'wise',
    strength: 'strong',
    success: 'successful',
    care: 'careful',
    honesty: 'honest',
    confidence: 'confident',
    curiosity: 'curious',
    creativity: 'creative',
    responsibility: 'responsible',
    sensitivity: 'sensitive',
    generosity: 'generous',
  };
  const parallelPredicate =
    /\b(?:is|are|was|were)\s+([a-z]+(?:-[a-z]+)?),\s+([a-z]+(?:-[a-z]+)?),\s+and\s+has\s+a\s+lot\s+of\s+([a-z]+)\b/gi;
  while ((match = parallelPredicate.exec(text)) !== null) {
    const adjective = ADJECTIVE_FROM_NOUN[match[3].toLowerCase()];
    if (!adjective) continue;
    const andStart = match.index + match[0].lastIndexOf('and has a lot of');
    emit(
      out,
      text,
      'SYN-PARALLEL-PRED-ADJ-001',
      andStart,
      match.index + match[0].length,
      `and ${matchCase(match[3], adjective)}`,
      'SYN',
      'A coordinated predicate after a copula takes parallel adjectives.'
    );
  }

  // "Being that the data was incomplete" -> "Because the data was incomplete".
  const beingThat = /\bBeing that\b(?=\s+[A-Za-z])/g;
  while ((match = beingThat.exec(text)) !== null) {
    emit(
      out,
      text,
      'SUBJ-BEING-THAT-001',
      match.index,
      match.index + match[0].length,
      matchCase(match[0], 'because'),
      'SYN',
      '"Being that" is nonstandard; use the subordinator "because" or "since".'
    );
  }

  // "Whomever wants the report" -> "Whoever wants the report".
  const whomeverSubject =
    /\bWhomever\s+(wants|wishes|needs|likes|has|is|are|was|were|will|can|could|should|must|may|might|does|do|did|asked|applied|wrote|said|called|went|came|saw|knew|left|arrived|finished|completed|submitted|registered|signed|attended|comes|goes|takes|makes|gives|knows|thinks|believes)\b/g;
  while ((match = whomeverSubject.exec(text)) !== null) {
    emit(
      out,
      text,
      'PRON-WHOEVER-SUBJECT-001',
      match.index,
      match.index + match[0].split(/\s/)[0].length,
      'Whoever',
      'PRON',
      'The subject of a finite verb takes the nominative "whoever", not "whomever".'
    );
  }

  // "whoever need it" -> "whoever needs it".
  const whoeverAgree =
    /\bwhoever\s+(need|want|wish|like|have|do|know|write|ask|come|take|make|give|say|think|believe|read|study|work|live)\b/gi;
  while ((match = whoeverAgree.exec(text)) !== null) {
    emit(
      out,
      text,
      'AGR-WHOEVER-001',
      match.index,
      match.index + match[0].length,
      `whoever ${matchCase(match[1], thirdPersonSingular(match[1].toLowerCase()))}`,
      'AGR',
      'The free relative "whoever" takes third-person singular agreement.'
    );
  }

  // "the book whose I recommended" -> "the book which I recommended".
  const whoseObject =
    /\b(book|paper|report|article|file|document|car|house|novel|film|movie|song|picture|painting|proposal|plan|method|approach|example|problem|topic|subject|course|programme|program)\s+whose\s+(I|you|he|she|we|they|the\s+[a-z]+|[A-Z][a-z]+)\s+([a-z]+)\b/gi;
  while ((match = whoseObject.exec(text)) !== null) {
    // Under /i, [A-Z][a-z]+ would otherwise match any lowercase noun
    // ("the book whose cover is torn" is a valid possessive relative).
    if (!/^(?:I|you|he|she|we|they|the\s+[a-z]+|[A-Z][a-z]+)$/.test(match[2])) continue;
    const whoseStart = match.index + match[1].length + 1;
    emit(
      out,
      text,
      'REL-WHOSE-OBJECT-001',
      whoseStart,
      whoseStart + 5,
      'which',
      'PRON',
      'An inanimate object of a relative clause takes "which"/"that", not the possessive "whose".'
    );
  }

  return out;
}

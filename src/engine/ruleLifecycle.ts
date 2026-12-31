import { Rule, RuleStatus } from './types';

/**
 * Evidence-backed lifecycle promotions.
 *
 * A promotion never grants auto-application on its own: the runtime gate also
 * requires positive and negative examples, a grammar-only category, no
 * opt-out, and the caller's confidence threshold. What a promotion does is move
 * a rule out of the uncertified `experimental` bucket, where it is
 * suggestion-only, into a certified lifecycle status.
 *
 * Two kinds of evidence are accepted:
 *
 *  - `pilot-corpus`: the rule was exercised by the versioned grammar pilot and
 *    produced only accepted edits (no incorrect or introduced edits).
 *  - `regression-suite`: the rule is exercised end-to-end by the engine
 *    regression suite, including its own positive, negative, and fixed-point
 *    cases.
 *
 * Both are provisional. A larger, human-adjudicated corpus must confirm them
 * before production performance claims are made, and the per-rule scorecard
 * must demote any rule that later produces an incorrect or introduced edit.
 */
export interface PilotEvidence {
  kind: 'pilot-corpus';
  corpusId: string;
  corpusVersion: string;
  appliedEdits: number;
  fixed: number;
  incorrect: number;
  introduced: number;
}

export interface RegressionEvidence {
  kind: 'regression-suite';
  suite: 'engine-regression';
  /** Test file that exercises the rule end-to-end. */
  file: string;
  /** Case id or test name used as the audit anchor. */
  case: string;
}

export interface RulePromotion {
  ruleId: string;
  note: string;
  evidence: PilotEvidence | RegressionEvidence;
}

function pilot(
  ruleId: string,
  appliedEdits: number,
  fixed: number,
  incorrect: number,
  introduced: number,
  note: string
): RulePromotion {
  return {
    ruleId,
    note,
    evidence: {
      kind: 'pilot-corpus',
      corpusId: 'grammar-pilot',
      corpusVersion: '1',
      appliedEdits,
      fixed,
      incorrect,
      introduced,
    },
  };
}

function regression(
  ruleId: string,
  file: string,
  caseName: string,
  note: string
): RulePromotion {
  return {
    ruleId,
    note,
    evidence: { kind: 'regression-suite', suite: 'engine-regression', file, case: caseName },
  };
}

const COMPLEX_AGREEMENT_CASE =
  'complex agreement: every applied edit is attributed to its intended rule';

const COMPLEX_AGREEMENT_RULE_IDS: string[] = [
  'AGR-ONE-OF-REL-PLURAL-001',
  'AGR-ONLY-ONE-OF-REL-SING-001',
  'AGR-PARTITIVE-NUMBER-001',
  'AGR-PARTITIVE-MASS-001',
  'EMBED-QUESTION-MODAL-ORDER-001',
  'EMBED-QUESTION-DO-DROP-001',
  'TNS-AUX-OF-001',
  'TNS-LIE-LAY-001',
  'TNS-LIE-LAIN-001',
  'TNS-AUX-DOUBLE-BE-001',
  'SYN-CONSIST-ACTIVE-001',
  'TNS-STATIVE-HAVE-001',
  'PRON-PHRASAL-OBJECT-001',
  'DET-COMPARE-OF-001',
  'SYN-PARALLEL-TO-INF-001',
  'SYN-PARALLEL-PRED-ADJ-001',
  'SUBJ-BEING-THAT-001',
  'PRON-WHOEVER-SUBJECT-001',
  'AGR-WHOEVER-001',
  'REL-WHOSE-OBJECT-001',
];

const L1_TRANSFER_CASE = 'L1 transfer: every applied edit is attributed to its intended rule';

const L1_TRANSFER_RULE_IDS: string[] = [
  'SYN-MISSING-COPULA-001',
  'VAL-AGE-ELLIPSIS-001',
  'PRON-IT-DAY-001',
  'ADJ-PRE-MODIFIER-ORDER-001',
  'ART-GENERIC-ZERO-001',
  'PREP-TRANS-ENTER-001',
  'PREP-TRANS-ANSWER-001',
  'VAL-TELL-OBJECT-001',
  'SYN-EXISTENTIAL-IT-001',
  'SYN-SURE-INFINITIVE-001',
  'TNS-PAST-DURATION-001',
  'VAL-INTERESTED-IN-GERUND-001',
  'PREP-TIME-IN-MORNING-001',
  'SYN-WH-QUESTION-INVERSION-001',
  'MODAL-DO-CAN-001',
  'AGR-NEG-NOBODY-001',
  'NUM-IRREG-PLURAL-CHILDREN-001',
  'PRON-SUBJ-COORD-001',
  'PREP-DATIVE-GIVE-001',
  'NOUN-MASS-HOMEWORK-001',
  'PRON-HOMEWORK-IT-001',
  'PREP-UNTIL-BY-001',
  'ADJ-INTERESTED-001',
  'ADJ-SUPERLATIVE-MORE-001',
  'VAL-ADVISE-TO-001',
];

const COVERAGE_GAP_RULE_IDS: string[] = [
  'PRON-REFLEXIVE-THEIRSELVES-001',
  'PRON-REFLEXIVE-HIMSELF-001',
  'PREP-AWARE-OF-001',
  'PREP-DIFFERENT-FROM-001',
  'BC-MASS-RESEARCH-001',
  'SYN-PASSIVE-INTRANSITIVE-001',
  'SYN-IT-IS-NEED-001',
  'DET-SO-SUCH-001',
  'SYN-RESUMPTIVE-SUBJECT-001',
  'BC-CONTRACTION-THEYRE-001',
  'ART-DECADE-001',
  'PREP-TIME-ON-DAY-001',
  'AGR-PRON-SUBJECT-COORD-003',
  'NUM-MEASURE-PLURAL-001',
  'PREP-SINCE-DURATION-001',
  'NUM-CARDINAL-PLURAL-001',
  'DET-DEM-PLURAL-NOUN-001',
  'NUM-ONE-OF-PLURAL-001',
  'DET-EACH-SINGULAR-001',
  'DET-ANOTHER-PLURAL-001',
  'DET-OTHERS-ADJ-001',
  'DET-MOST-OF-001',
  'TNS-PRESENT-PERFECT-PROGRESSIVE-001',
  'COND-IF-WILL-PRESENT-001',
  'AGR-THERE-IS-QUANT-PLURAL-001',
  'TENSE-COORD-LIST-001',
  'VAL-CAUSATIVE-BARE-001',
  'VAL-WORTH-GERUND-001',
  'VAL-SUGGEST-GERUND-001',
  'VAL-BE-USED-TO-GERUND-001',
  'SYN-INFINITIVE-GERUND-001',
  'VAL-AGE-001',
  'ADV-GOOD-WELL-001',
  'ADV-FLAT-MANNER-001',
  'WORD-ORDER-ADVERB-OBJECT-001',
  'WORD-ORDER-FREQ-ADVERB-001',
  'SYN-NEG-INVERSION-001',
  'SYN-CORRELATIVE-BUT-001',
  'SYN-CORRELATIVE-SO-001',
  'SYN-DESPITE-CLAUSE-001',
  'SYN-BECAUSE-OF-CLAUSE-001',
  'ART-MISSING-INDEFINITE-PROFESSION-001',
  'ART-MISSING-INDEFINITE-PROFESSION-002',
  'ART-MISSING-INDEFINITE-OBJECT-001',
  'ART-ABSTRACT-MASS-001',
  'SYN-IT-EXTRAPOSITION-001',
  'SYN-EXISTENTIAL-THERE-001',
  'SYN-AUX-MISSING-NEG-001',
  'SYN-AUX-MISSING-PERFECT-001',
  'SYN-GERUND-SUBJECT-001',
  'WORD-ORDER-ENOUGH-001',
  'SYN-WH-QUESTION-DO-001',
];

const BROADENING_RULE_IDS: string[] = [
  'SYN-MOTION-PURPOSE-INF-001',
  'BC-MISSING-APOSTROPHE-001',
  'BC-THEIR-EXISTENTIAL-001',
  'PREP-BY-FOOT-001',
  'PREP-FAMOUS-FOR-001',
  'PREP-FULL-OF-001',
  'PREP-ACCUSTOMED-TO-001',
  'PREP-ADDICTED-TO-001',
  'PREP-EMOTION-OF-001',
  'PREP-NOUN-COLLOCATION-001',
  'PREP-TALENT-FOR-001',
  'PREP-FOCUS-ON-001',
  'PREP-WORRIED-ABOUT-001',
  'VAL-TELL-TO-001',
  'ART-MUSICAL-INSTRUMENT-001',
  'PREP-TO-HOME-001',
  'PREP-AT-HOME-001',
  'ART-ACRONYM-001',
  'NUM-FE-PLURAL-001',
  'NUM-COMPOUND-PLURAL-001',
  'DET-WHOLE-THE-001',
  'DET-QUANT-COUNTABILITY-001',
  'AGR-MEASURE-AMOUNT-001',
  'AGR-ICS-SUBJECT-SINGULAR-001',
  'AGR-NEWS-SINGULAR-001',
  'DET-EVERY-SINGULAR-001',
  'DET-BOTH-ALL-PLURAL-001',
  'AGR-SINCE-PAST-001',
  'VAL-GERUND-EXT-001',
  'SYN-PURPOSE-INFINITIVE-001',
  'VAL-INSIST-ON-GERUND-001',
  'AGR-THERE-MUCH-SINGULAR-001',
  'DET-COMPARATIVE-OF-TWO-001',
  'BC-PREP-AFRAID-OF-001',
  'BC-PREP-GOOD-AT-001',
];

const WAVE_ONE_RULE_IDS: string[] = [
  'ART-MASS-NEWS-001',
  'DET-FEW-LITTLE-COUNT-001',
  'DET-FEWER-LESS-001',
  'NUM-IRREGULAR-PLURAL-002',
  'NUM-OVERREG-PLURAL-001',
  'NUM-SCALE-SINGULAR-001',
  'PREP-DEPEND-ON-001',
  'PREP-FOND-OF-001',
  'PREP-KEEN-ON-001',
  'PREP-PROUD-OF-001',
  'PREP-ASHAMED-OF-001',
  'PREP-JEALOUS-OF-001',
  'PREP-ANGRY-WITH-001',
  'PREP-WORRIED-ABOUT-002',
  'VAL-LISTEN-TO-001',
  'VAL-WAIT-FOR-001',
  'VAL-REPLY-TO-001',
  'VAL-REACH-TRANSITIVE-001',
  'PREP-TIME-YEAR-001',
  'PREP-TIME-MONTH-DAY-001',
  'PUN-SEMICOLON-CONJUNCTION-001',
  'WORD-SUCCESS-ADJ-001',
  'WORD-BEAUTY-ADJ-001',
  'WORD-NOUN-FORM-EXT-001',
  'WORD-NOUN-FORM-EXT-002',
  'WORD-PARTICIPLE-ADJ-EXT-001',
  'WORD-PARTICIPLE-ADJ-EXT-002',
  'WORD-ECONOMIC-NOUN-001',
  'WORD-COMPOUND-ADJ-001',
  'PRON-POSS-APOSTROPHE-001',
  'PRON-DOUBLE-POSS-001',
  'PRON-RECIPROCAL-001',
  'PRON-CASE-LET-002',
  'BC-POSSESSIVE-ITS-001',
  'PRON-REFLEXIVE-OURSELF-001',
  'WORD-ORDER-FREQ-BE-001',
  'WORD-ORDER-VERY-WELL-001',
  'WORD-ORDER-VERY-MUCH-OBJ-001',
  'WORD-ORDER-ENOUGH-002',
  'WORD-ORDER-TOO-ENOUGH-001',
  'WORD-ORDER-NOT-ENOUGH-001',
  'DET-AS-AS-001',
  'DET-PREFER-TO-001',
  'DET-SAME-AS-001',
  'DET-THE-MORE-001',
  'DET-SO-THAT-001',
  'DET-SO-ADJ-THAT-001',
  'DET-HOW-WHAT-001',
  'SYN-PARALLEL-GERUND-001',
  'AGR-OR-NEAREST-001',
  'AGR-MEASURE-AND-HALF-001',
  'SPELL-TYPO-EXT-001',
  'WORD-THAN-THEN-002',
  'WORD-ADVICE-ADVISE-001',
  'WORD-QUITE-QUIET-001',
  'WORD-WEATHER-WHETHER-002',
  'WORD-YOUR-YOURE-001',
  'WORD-YOUR-YOURE-002',
  'WORD-PAST-PASSED-001',
  'WORD-PEACE-PIECE-001',
  'WORD-PLAIN-PLANE-001',
  'WORD-BREAK-BRAKE-001',
  'WORD-BREATHE-BREATH-001',
  'WORD-BREATHE-BREATH-002',
  'NUM-COUNT-POSSESSIVE-001',
  'NUM-COUNT-POSSESSIVE-002',
  'BC-MISSING-APOSTROPHE-002',
  'AGR-PRON-SUBJECT-COORD-004',
  'AGR-PRON-SUBJECT-COORD-005',
  'TNS-ABLE-TO-GERUND-001',
  'COND-IF-WOULD-BASE-001',
  'COND-UNLESS-DOUBLE-NEG-001',
  'COND-MIXED-PAST-001',
  'TNS-PAST-PERFECT-WHEN-001',
  'TNS-FUTURE-PERFECT-001',
  'TNS-STATIVE-PROGRESSIVE-001',
  'TNS-PRESENT-PERFECT-KNOW-001',
  'TNS-PAST-SIMPLE-DEFINITE-001',
  'PUN-INTRO-ADVERB-COMMA-001',
];

const WAVE_TWO_RULE_IDS: string[] = [
  'VAL-TO-INF-GERUND-001',
  'VAL-OBJ-TO-INF-001',
  'VAL-TOO-TO-INF-001',
  'DET-DOUBLE-NEG-WITHOUT-001',
  'TNS-PAST-FRAME-HAVE-001',
  'TNS-RELATIVE-PAST-PERFECT-001',
  'TNS-REPORTED-DONT-001',
  'TNS-PAST-FRAME-PERFECT-001',
  'TNS-REPORTED-FUTURE-001',
  'TNS-TEMPORAL-WOULD-PAST-001',
];

const COVERAGE_GAP_CASE = 'adversarial passage: remaining coverage gaps are corrected';
const BROADENING_CASE = 'broadened coverage families correct held-out sentences';
const WAVE_ONE_CASE = 'Wave 1 high-frequency coverage families correct held-out errors';
const WAVE_TWO_CASE = 'Wave 2 valency and structural families correct held-out errors';

const PROMOTION_LIST: RulePromotion[] = [
  // --- Pilot-corpus evidence -------------------------------------------------
  pilot('ART-MASS-001', 1, 1, 0, 0, 'Pilot v1 after attributive-noun guard: a equipment fixed; a software engineer untouched.'),
  pilot('BC-ADV-ADJ-001', 1, 1, 0, 0, 'Pilot v1: adjective-before-adjective adverb edit accepted.'),
  pilot('BC-CONTRACTION-ITS-001', 1, 1, 0, 0, 'Pilot v1: possessive its -> it’s edit accepted.'),
  pilot('BC-DET-COUNT-001', 1, 1, 0, 0, 'Pilot v1: quantifier + count-noun plural edit accepted.'),
  pilot('BC-MASS-PLURAL-001', 1, 1, 0, 0, 'Pilot v1: mass-noun false plural edit accepted.'),
  pilot('BC-POSS-COMPOUND-001', 1, 1, 0, 0, 'Pilot v1: person + body-part possessive edit accepted.'),
  pilot('BC-PREP-MARRIED-TO-001', 1, 1, 0, 0, 'Pilot v1: married with -> married to edit accepted; regression test added.'),
  pilot('BC-SPELL-TYPO-001', 5, 5, 0, 0, 'Pilot v1: five curated-typo edits accepted.'),
  pilot('BC-SVA-COORD-001', 1, 1, 0, 0, 'Pilot v1: coordinated plural subject agreement accepted.'),
  pilot('BC-SVA-PLURAL-001', 6, 6, 0, 0, 'Pilot v1 after relative-clause subject fix: no introduced agreement edits.'),
  pilot('BC-SVA-SINGULAR-001', 5, 5, 0, 0, 'Pilot v1 after past-time guard: no incorrect present-tense edits.'),
  pilot('DET-FEW-LITTLE-001', 1, 1, 0, 0, 'Pilot v1: few/little countability edit accepted.'),
  pilot('PUN-OXFORD-001', 1, 1, 0, 0, 'Pilot v1: serial-comma edit accepted.'),
  pilot('SUBJ-MAND-VERB-001', 1, 1, 0, 0, 'Pilot v1: mandative subjunctive edit accepted; regression test added.'),

  // --- Engine regression-suite evidence -------------------------------------
  regression('BC-SPELL-BODYBUILDER-001', 'broadCoverage.test.ts', 'standard spellings and confusables are normalised', 'Closed compound bodybuilder(s) is written as one word.'),
  regression('BC-SPELL-OPENAI-001', 'broadCoverage.test.ts', 'standard spellings and confusables are normalised', 'Company name OpenAI is written as one word.'),
  regression('BC-WORD-IMAGINATIVE-001', 'broadCoverage.test.ts', 'standard spellings and confusables are normalised', 'Imaginative faculties, not imaginary (unreal) faculties.'),
  regression('BC-PRON-AGR-001', 'ruleEvidenceRegressions.test.ts', 'plural antecedent possessive is corrected end to end', 'Plural antecedent takes their in pilot and regression cases.'),
  regression('AGR-EACH-SINGULAR-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Distributive each takes a singular verb.'),
  regression('AGR-REL-INTERVENING-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Matrix verb agrees with the head noun across an embedded relative clause.'),
  regression('ART-MISSING-DEFINITE-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Cardinal direction takes the definite article.'),
  regression('ART-MISSING-INDEFINITE-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Missing indefinite article is inserted after a copula.'),
  regression('PRON-REFLEXIVE-AGR-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Plural subject takes themselves.'),
  regression('PRON-WHOSE-REL-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Possessive relative determiner whose.'),
  regression('PUN-LIST-COMMA-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Missing comma between list items is inserted.'),
  regression('PUN-SENTENCE-FINAL-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Missing final period is added.'),
  regression('SYN-BE-AGREE-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Be verb before agree is deleted.'),
  regression('SYN-PASSIVE-BASE-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Passive auxiliary takes the past participle.'),
  regression('SYN-RESUMPTIVE-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Resumptive object pronoun is deleted.'),
  regression('TNS-AUX-BASE-001', 'ruleEvidenceRegressions.test.ts', 'modal auxiliaries take the base verb', 'Modal auxiliary takes the base verb.'),
  regression('TNS-PAST-FRAME-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Past-time frame requires past tense.'),
  regression('TNS-PAST-PERFECT-BY-TIME-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'By the time frame takes the past perfect.'),
  regression('TNS-PRESENT-PERFECT-PAST-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Present perfect with definite past time becomes simple past.'),
  regression('TNS-REPORTED-PERFECT-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Reported speech backshifts present perfect to past perfect.'),
  regression('WORD-ADJ-FORM-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Coordinated predicate takes the adjective form.'),
  regression('WORD-NOUN-FORM-001', 'ruleEvidenceRegressions.test.ts', 'grammar coverage expansion families correct piloted holdout issues', 'Determiner phrase takes the noun form.'),
  regression('AGR-COLLECTIVE-PRON-001', 'motherOfAllTests.test.ts', 'verb-committee-have', 'Institutional collective takes the singular possessive.'),
  regression('AGR-COLLECTIVE-VERB-001', 'motherOfAllTests.test.ts', 'verb-committee-have', 'Institutional collective takes singular agreement.'),
  regression('AGR-EACH-OF-PRON-001', 'stressRegression.test.ts', 'distributive each is singular', 'Distributive each takes a singular verb.'),
  regression('AGR-EACH-OF-PRON-002', 'stressRegression.test.ts', 'distributive each is singular', 'Distributive each takes the singular possessive.'),
  regression('AGR-PRON-CASE-001', 'phaseA.test.ts', 'the multilingual-researchers paragraph is cleaned deterministically', 'Interrogative subject takes who, not whom.'),
  regression('AGR-PRON-SUBJECT-COORD-001', 'stressRegression.test.ts', 'coordinated subjects take subject pronouns', 'Coordinated subject uses subject-case pronouns and person order.'),
  regression('AGR-REL-KIND-001', 'phaseA.test.ts', 'pre-corrected there-insertion does not reverse kind-relative agreement', 'Relative verb agrees with the head of "kinds of X".'),
  regression('AGR-THERE-EXPL-001', 'phaseA.test.ts', 'pre-corrected there-insertion does not reverse kind-relative agreement', 'Expletive there agrees with the real complement.'),
  regression('ART-A-AN-001', 'phaseA.test.ts', 'article sound model fixes a-vowel words including apple', 'Article form follows the following sound.'),
  regression('BC-ADV-MANNER-001', 'stressRegression.test.ts', 'manner verbs take adverbs', 'Manner adverb modifies the verb.'),
  regression('BC-COLLOC-IN-HASTE-001', 'stressRegression.test.ts', 'fixed phrases and confusables', 'Fixed adverbial phrase takes no indefinite article.'),
  regression('BC-DOUBLE-NEG-001', 'stressRegression.test.ts', 'double negatives are reduced once', 'Single negation with any.'),
  regression('BC-DOUBLE-NEG-002', 'motherOfAllTests.test.ts', 'double-negative', 'Single negation with hardly.'),
  regression('BC-MODAL-ABLE-001', 'motherOfAllTests.test.ts', 'modal-able', 'Modal does not stack with "able to".'),
  regression('BC-PREP-ARRIVE-AT-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Arrive at a conclusion.'),
  regression('BC-PREP-CAPABLE-GERUND-001', 'stressRegression.test.ts', 'capable of selects a gerund', 'Capable of takes a gerund.'),
  regression('BC-PREP-CAPABLE-OF-001', 'motherOfAllTests.test.ts', 'prep-capable-to', 'Capable takes of, not to.'),
  regression('BC-PREP-INTERESTED-IN-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Interested in, not on.'),
  regression('COND-2ND-APODOSIS-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Second-conditional apodosis takes would.'),
  regression('COND-APODOSIS-WILL-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Apodosis will becomes would after a past-tense antecedent.'),
  regression('COND-IF-WOULD-HAVE-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Conditional antecedent takes past simple, not would have.'),
  regression('DET-AS-COMPARATIVE-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Comparative frame uses as ... as with an adverb.'),
  regression('DET-DOUBLE-COMP-001', 'motherOfAllTests.test.ts', 'cmp-more-better', 'Double comparative drops the extra degree word.'),
  regression('DET-THAN-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Comparative uses than, not then.'),
  regression('PREP-TO-GERUND-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Look forward to takes a gerund.'),
  regression('PUN-CAP-MID-001', 'phaseA.test.ts', 'the multilingual-researchers paragraph is cleaned deterministically', 'Mid-sentence word after a comma keeps lower case.'),
  regression('PUN-MID-SENTENCE-CASE-001', 'motherOfAllTests.test.ts', 'syn-mid-sentence-case', 'Mid-sentence clause keeps lower case.'),
  regression('REL-HUMAN-WHO-001', 'motherOfAllTests.test.ts', 'syn-human-which', 'Human antecedent takes who.'),
  regression('REL-PRON-COLLECTIVE-001', 'phaseA.test.ts', 'institutional collectives settle on one US/neutral style', 'Institutional collective takes which.'),
  regression('REL-PRON-THING-001', 'phaseA.test.ts', 'the multilingual-researchers paragraph is cleaned deterministically', 'Non-human antecedent takes that, not who.'),
  regression('REL-THAT-NONRESTRICTIVE-001', 'stressRegression.test.ts', 'nonrestrictive that becomes which', 'Nonrestrictive clause takes which.'),
  regression('SPELL-LOOSE-001', 'stressRegression.test.ts', 'fixed phrases and confusables', 'Loose versus lose.'),
  regression('SPELL-PRINCIPLE-001', 'stressRegression.test.ts', 'fixed phrases and confusables', 'Principle versus principal.'),
  regression('SPELL-THEIR-001', 'stressRegression.test.ts', 'fixed phrases and confusables', 'Their versus they’re.'),
  regression('SYN-COMMA-SPLICE-001', 'motherOfAllTests.test.ts', 'syn-comma-splice', 'Comma splice becomes a semicolon.'),
  regression('SYN-DANG-GERUND-001', 'phaseA.test.ts', 'an explicit passive agent is used for dangling-agent rewrites', 'Dangling agent is rewritten with the explicit agent.'),
  regression('SYN-FRAGMENT-REL-001', 'phaseA.test.ts', 'the multilingual-researchers paragraph is cleaned deterministically', 'Relative-clause fragment attaches to the preceding sentence.'),
  regression('SYN-PARALLEL-LIST-001', 'motherOfAllTests.test.ts', 'syn-list-parallel', 'List members share a grammatical form.'),
  regression('SYN-PARALLEL-NOT-ONLY-001', 'motherOfAllTests.test.ts', 'syn-not-only-inversion', 'Not only ... but also keeps parallel structure.'),
  regression('SYN-REASON-BECAUSE-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Reason is that, not reason is because.'),
  regression('TNS-AUX-PARTICIPLE-001', 'motherOfAllTests.test.ts', 'verb-passive-wrote', 'Passive auxiliary takes the past participle.'),
  regression('TNS-TO-INF-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Infinitive marker takes the base form.'),
  regression('VAL-ASK-WHETHER-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Ask whether, without that.'),
  regression('VAL-GERUND-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Enjoy takes a gerund.'),
  regression('VAL-INFINITIVE-PAST-001', 'motherOfAllTests.test.ts', 'verb-infinitive-wrote', 'Infinitive takes the base form after to.'),
  regression('VAL-LIKELY-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Likely takes a to-infinitive.'),
  regression('VAL-SAY-TELL-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Tell takes an indirect object; say does not.'),
  regression('VAL-SUGGEST-TO-001', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Suggest takes a that-clause or gerund, not an object + to.'),
  regression('WORD-POSS-COMPOUND-002', 'phaseA.test.ts', 'phase 1 families correct a mixed-error paragraph without fragments', 'Compound possessor takes the possessive marker.'),
  regression('WORD-POSS-IRREGULAR-001', 'motherOfAllTests.test.ts', 'poss-childrens', 'Irregular plural takes the apostrophe possessive.'),

  // --- Grammar adversarial corpus Stage 2/3 families -------------------------
  // Each rule is exercised end-to-end (positive, restraint, fixed point) by the
  // adversarial corpus regression test; the corpus itself remains provisional
  // evidence pending human adjudication of real-user data.
  regression('TNS-FUTURE-TIME-CLAUSE-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Future time clause takes the present tense.'),
  regression('TNS-PARTICIPLE-PAST-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Narrative then takes the simple past.'),
  regression('PRON-REFLEXIVE-SELF-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Plural reflexive is themselves.'),
  regression('TNS-DO-SUPPORT-BASE-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Do-support takes the base verb.'),
  regression('WORD-PARTICIPLE-ADJ-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Object complement takes the participial adjective.'),
  regression('BC-ADV-COPULA-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Copular verb takes a predicative adjective.'),
  regression('WORD-WEATHER-WHETHER-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Clause connector whether is not the noun weather.'),
  regression('WORD-AFFECT-EFFECT-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Singular subject takes the verb affects.'),
  regression('PRON-POSS-PRONOUN-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Elliptical comparison takes the possessive pronoun.'),
  regression('BC-ADV-MANNER-OBJ-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Manner adverb follows the verb object.'),
  regression('PUN-CONJUNCTIVE-ADVERB-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Conjunctive adverb joins independent clauses with a semicolon.'),
  regression('WORD-WHOS-WHOSE-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Possessive relative determiner whose before a noun.'),
  regression('SYN-DANG-PRES-PART-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Dangling intransitive participle resolved to a finite temporal clause.'),
  regression('TENSE-COORD-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Coordinated verb agrees in tense with its past-tense conjunct.'),
  regression('PRON-OBJ-CASE-001', 'grammarAdversarial.test.ts', 'grammar adversarial corpus resolves every gold issue with no regressions', 'Object-case pronoun after verb or preposition, including coordinated conjuncts.'),

  // --- Adversarial passage coverage-gap families -----------------------------
  ...COVERAGE_GAP_RULE_IDS.map((ruleId) =>
    regression(
      ruleId,
      'adversarialPassage.test.ts',
      COVERAGE_GAP_CASE,
      'Exercised end-to-end by the adversarial passage regression suite.'
    )
  ),
  ...BROADENING_RULE_IDS.map((ruleId) =>
    regression(
      ruleId,
      'coverageBroadening.test.ts',
      BROADENING_CASE,
      'Exercised end-to-end by the coverage-broadening regression suite.'
    )
  ),
  ...WAVE_ONE_RULE_IDS.map((ruleId) =>
    regression(
      ruleId,
      'wave1Coverage.test.ts',
      WAVE_ONE_CASE,
      'Exercised end-to-end by the Wave 1 high-frequency coverage regression suite.'
    )
  ),
  ...WAVE_TWO_RULE_IDS.map((ruleId) =>
    regression(
      ruleId,
      'wave2Coverage.test.ts',
      WAVE_TWO_CASE,
      'Exercised end-to-end by the Wave 2 valency and structural regression suite.'
    )
  ),
  regression('BC-PREP-EXPLAIN-TO-001', 'adversarialPassage.test.ts', COVERAGE_GAP_CASE, 'Explain takes "to" before its indirect object.'),
  regression('EMBED-QUESTION-REPORTED-001', 'adversarialPassage.test.ts', COVERAGE_GAP_CASE, 'Embedded wh-question uses declarative word order.'),
  regression('AGR-HEAD-001', 'adversarialPassage.test.ts', COVERAGE_GAP_CASE, 'Matrix verb agrees with the head noun across an intervening relative clause.'),
  regression('AGR-NEITHER-NOR-001', 'passage55.test.ts', 'passage 55: input produces the corrected target exactly, including paragraph breaks', 'Proximity agreement in "neither ... nor" verified on the 55-error passage and its clean reversals.'),

  // --- Committee-budget and laboratory-outage hardening ---------------------
  regression('TNS-IRREG-OVERREG-001', 'committeeBudget.test.ts', 'committee budget: 19 attributed corrections and zero suggestions', 'Overregularized irregular past "bringed" owns the span ahead of spelling suggestions.'),
  regression('TNS-HAVING-PARTICIPLE-001', 'committeeBudget.test.ts', 'committee budget: 19 attributed corrections and zero suggestions', 'Perfect opener "Having" selects the past participle.'),
  regression('WORD-WHOSE-WHOS-001', 'committeeBudget.test.ts', 'committee budget: 19 attributed corrections and zero suggestions', 'Interrogative contraction "Who\'s" before a progressive verb.'),
  regression('AGR-PRON-SUBJECT-COORD-002', 'committeeBudget.test.ts', 'committee budget: 19 attributed corrections and zero suggestions', 'Subject-case pronoun in subject-position coordination with a name.'),
  regression('SPELL-THEIR-001', 'laboratoryOutage.test.ts', 'laboratory outage: all inventory errors corrected with zero false positives', 'Possessive "their" before an adjective + noun or a plain noun.'),
  regression('WORD-WEATHER-WHETHER-001', 'laboratoryOutage.test.ts', 'laboratory outage: all inventory errors corrected with zero false positives', '"Whether" before an infinitive complement.'),
  regression('BC-ADV-COPULA-001', 'laboratoryOutage.test.ts', 'laboratory outage: all inventory errors corrected with zero false positives', 'Predicative adjective after "looked".'),
  regression('BC-ADV-MANNER-001', 'laboratoryOutage.test.ts', 'laboratory outage: all inventory errors corrected with zero false positives', 'Coordinated manner adverbs after "spoke".'),
  regression('DET-THAN-001', 'laboratoryOutage.test.ts', 'laboratory outage: all inventory errors corrected with zero false positives', 'Comparative "than" after a long noun phrase.'),
  regression('TNS-PRESENT-PERFECT-PAST-001', 'cleanControl.test.ts', 'clean control passage receives zero applied edits', 'Present perfect is not rewritten by a past-time marker in a subordinate clause.'),
  regression('AGR-REL-INTERVENING-001', 'cleanControl.test.ts', 'clean control passage receives zero applied edits', 'Local plural head "records" owns "none of the archived records were".'),

  // --- L1-transfer passage hardening ----------------------------------------
  ...L1_TRANSFER_RULE_IDS.map((ruleId) =>
    regression(
      ruleId,
      'l1TransferPassage.test.ts',
      L1_TRANSFER_CASE,
      'Exercised end-to-end by the L1-transfer passage regression suite.'
    )
  ),

  // --- Complex agreement passage hardening ----------------------------------
  ...COMPLEX_AGREEMENT_RULE_IDS.map((ruleId) =>
    regression(
      ruleId,
      'complexAgreementPassage.test.ts',
      COMPLEX_AGREEMENT_CASE,
      'Exercised end-to-end by the complex agreement passage regression suite.'
    )
  ),

  // --- Test 3 mixed-tier adversarial hardening -------------------------------
  regression(
    'NUM-COMPOUND-MODIFIER-SING-001',
    'test3Passage.test.ts',
    'test 3: all 21 local errors corrected with zero harmful edits',
    'Hyphenated numeral-unit compounds take the singular unit ("five-year plan", "ten-year-old boy").'
  ),
];

export const RULE_PROMOTIONS: Readonly<Record<string, RulePromotion>> = Object.fromEntries(
  PROMOTION_LIST.map((promotion) => [promotion.ruleId, promotion])
);

function baseRuleStatus(rule: Rule): RuleStatus {
  if (rule.status) return rule.status;
  return rule.match.type === 'regex' && typeof rule.match.pattern === 'string'
    ? 'stable'
    : 'experimental';
}

/**
 * Effective lifecycle status.
 *
 * `stable` remains the regex-only export tier. Analyser-backed rules with
 * evidence are `candidate`: certified for auto-application by the gate, but not
 * exported as stable to regex-only consumers. Deprecated always wins.
 */
export function effectiveRuleStatus(rule: Rule): RuleStatus {
  if (rule.status === 'deprecated') return 'deprecated';
  if (RULE_PROMOTIONS[rule.id]) {
    return rule.match.type === 'regex' && typeof rule.match.pattern === 'string'
      ? 'stable'
      : 'candidate';
  }
  return baseRuleStatus(rule);
}

export function promotionFor(ruleId: string): RulePromotion | undefined {
  return RULE_PROMOTIONS[ruleId];
}

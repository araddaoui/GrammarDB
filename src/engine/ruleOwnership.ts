import { Rule } from './types';

/**
 * Canonical rule ownership for overlapping error spans.
 *
 * Overlap resolution sorts by lifecycle auto-eligibility, then priority, then
 * confidence (see engine.ts). Specific families must deterministically outrank
 * generic fallbacks so the accepted output never depends on rule declaration
 * order or confidence ties.
 */
export const OWNERSHIP_PRIORITIES: Readonly<Record<string, number>> = {
  // Proximity agreement owns "neither ... nor", ahead of generic singular SVA.
  'AGR-NEITHER-NOR-001': 96,
  // Irregular participle owns "is broke" ahead of generic auxiliary participle agreement.
  'MODAL-PERF-IRREG-BROKE-001': 96,
  // Distributive "each of" owns are/were/have concord ahead of generic BC-SVA-*.
  'AGR-EACH-OF-ARE-001': 95,
  'AGR-EACH-OF-WERE-001': 95,
  'AGR-EACH-OF-001': 94,
  // Lexically guarded "not enough ADJ" owns the overlap with the broader enough family.
  'WORD-ORDER-NOT-ENOUGH-001': 92,
  // Conditional "would have" owns the overlap with "would + base".
  'COND-IF-WOULD-HAVE-001': 94,
  'COND-PAST-HYPO-001': 95,
  // Embedded wh-question word order owns the overlap with the inversion family.
  'EMBED-QUESTION-REPORTED-001': 96,
  // Plural noun phrase in "there is" owns the overlap with the quantifier family.
  'AGR-THERE-IS-PLUR-001': 92,
  // Curated irregular overregularization owns the span ahead of spell suggestions.
  'TNS-IRREG-OVERREG-001': 95,
  // Interrogative contraction owns "Whose going" ahead of generic homophone rules.
  'WORD-WHOSE-WHOS-001': 95,
  // Idiomatic "irregardless" owns the overlap with generic spell correction.
  'USAGE-IRREGARDLESS-001': 94,
  // Elliptical age concord owns "have/has twenty" ahead of generic singular SVA.
  'VAL-AGE-ELLIPSIS-001': 96,
  // Complex subject-verb agreement owns relative and partitive frames ahead of
  // generic BC-SVA-* rules whose narrower span would otherwise win the overlap.
  'AGR-ONE-OF-REL-PLURAL-001': 96,
  'AGR-ONLY-ONE-OF-REL-SING-001': 96,
  'AGR-PARTITIVE-NUMBER-001': 96,
  'AGR-PARTITIVE-MASS-001': 96,
  // Embedded question order and irregular lie-perfect own their spans cleanly.
  'EMBED-QUESTION-MODAL-ORDER-001': 96,
  'EMBED-QUESTION-DO-DROP-001': 96,
  'TNS-LIE-LAIN-001': 96,
  'SYN-PARALLEL-TO-INF-001': 96,
};

export interface OwnershipPair {
  owner: string;
  fallback: string;
  reason: string;
}

export const OWNERSHIP_PAIRS: readonly OwnershipPair[] = [
  {
    owner: 'AGR-NEITHER-NOR-001',
    fallback: 'BC-SVA-SINGULAR-001',
    reason: 'Nearer-subject agreement in "neither ... nor" must not be decided by generic singular SVA.',
  },
  {
    owner: 'MODAL-PERF-IRREG-BROKE-001',
    fallback: 'TNS-AUX-PARTICIPLE-001',
    reason: 'The irregular participle "broken" owns "is broke" without a priority tie.',
  },
  {
    owner: 'AGR-EACH-OF-WERE-001',
    fallback: 'AGR-EACH-OF-001',
    reason: 'Past-tense concord owns "each of the ... were".',
  },
  {
    owner: 'AGR-EACH-OF-ARE-001',
    fallback: 'AGR-EACH-OF-001',
    reason: 'Present-tense concord owns "each of the ... are".',
  },
  {
    owner: 'AGR-EACH-OF-001',
    fallback: 'BC-SVA-SINGULAR-001',
    reason: 'Distributive perfect concord owns "each of the ... have".',
  },
  {
    owner: 'WORD-ORDER-NOT-ENOUGH-001',
    fallback: 'WORD-ORDER-ENOUGH-001',
    reason: 'The lexically guarded "not enough ADJ" rule owns the overlap without relying on declaration order.',
  },
  {
    owner: 'COND-PAST-HYPO-001',
    fallback: 'COND-IF-WOULD-BASE-001',
    reason: '"If I would have known" is a past counterfactual, never "If I haved".',
  },
  {
    owner: 'COND-IF-WOULD-HAVE-001',
    fallback: 'COND-IF-WOULD-BASE-001',
    reason: '"If I would have more time" is owned by the auxiliary-have conditional family.',
  },
  {
    owner: 'EMBED-QUESTION-REPORTED-001',
    fallback: 'EMBED-QUESTION-INVERSION-002',
    reason: 'Embedded declarative word order owns the reported-question rewrite.',
  },
  {
    owner: 'AGR-THERE-IS-PLUR-001',
    fallback: 'AGR-THERE-IS-QUANT-PLURAL-001',
    reason: 'Plural noun-complement expletive agreement owns "There is several reasons".',
  },
  {
    owner: 'TNS-IRREG-OVERREG-001',
    fallback: 'BC-SPELL-SUGGEST-001',
    reason: 'Curated irregular morphology owns "bringed" ahead of nearest-word spelling guesses.',
  },
  {
    owner: 'WORD-WHOSE-WHOS-001',
    fallback: 'WORD-WHOS-WHOSE-001',
    reason: 'Interrogative contraction and possessive relative determiner own disjoint homophone frames.',
  },
  {
    owner: 'USAGE-IRREGARDLESS-001',
    fallback: 'SPELL-IRREGARDLESS-001',
    reason: 'Idiomatic lexical normalization owns "irregardless" without relying on declaration order.',
  },
];

/** Apply the canonical priority overrides without mutating the source rules. */
export function applyOwnershipPriorities(rules: Rule[]): Rule[] {
  return rules.map((rule) => {
    const priority = OWNERSHIP_PRIORITIES[rule.id];
    return priority === undefined ? rule : { ...rule, priority };
  });
}

/**
 * Committee budget passage supplied by the user on 2026-12-22/23.
 *
 * `COMMITTEE_BUDGET_INPUT` preserves the three original paragraphs.
 * `COMMITTEE_BUDGET_EXPECTED` pins the reviewed deterministic target.
 * `COMMITTEE_BUDGET_EDITS` pins all 19 net applied edits and rule attributions.
 * `COMMITTEE_BUDGET_CONTROLS` pins corrected sentences and restraint lookalikes.
 */

import { PassageEdit } from './passageHardening';

export const COMMITTEE_BUDGET_INPUT = `Last Tuesday, the committee of experts meet at 9 a.m. to discuss the budget, although nobody bringed their laptop. Each of the proposals have serious flaws, and neither the director nor the managers were willing to sign off on them. When Maya arrived, she seen that the slides was already printed, but she had forgot to include the appendix.

"We must fix this before Friday," Sarah said, "or the grant will be lost." Her and David has worked on the draft since three weeks, yet the numbers still dont align. Between you and I, the revised schedule is more worse than the original one, and it affects me more then you.

If the board had knew about the shortfall earlier, they would have cut travel first. Having finish the review, the report was sent to the dean, who's signature was missing. The team needs to quickly review the figures, focus on the core deliverables, and submitting a clean copy. Whose going to tell the chancellor that we ran out of funds, irregardless of the excuses?`;

export const COMMITTEE_BUDGET_EXPECTED = `Last Tuesday, the committee of experts meets at 9 a.m. to discuss the budget, although nobody brought their laptop. Each of the proposals has serious flaws, and neither the director nor the managers were willing to sign off on them. When Maya arrived, she saw that the slides were already printed, but she had forgotten to include the appendix.

"We must fix this before Friday," Sarah said, "or the grant will be lost." She and David have worked on the draft for three weeks, yet the numbers still don't align. Between you and me, the revised schedule is worse than the original one, and it affects me more than you.

If the board had known about the shortfall earlier, they would have cut travel first. Having finished the review, the report was sent to the dean, whose signature was missing. The team needs to quickly review the figures, focus on the core deliverables, and submit a clean copy. Who's going to tell the chancellor that we ran out of funds, regardless of the excuses?`;

export const COMMITTEE_BUDGET_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-SINGULAR-001', original: "meet", replacement: "meets" },
  { ruleId: 'TNS-IRREG-OVERREG-001', original: "bringed", replacement: "brought" },
  { ruleId: 'AGR-EACH-OF-001', original: "Each of the proposals have", replacement: "Each of the proposals has" },
  { ruleId: 'TNS-PAST-SIMPLE-SEEN-001', original: "she seen", replacement: "she saw" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "was", replacement: "were" },
  { ruleId: 'TNS-AUX-PARTICIPLE-001', original: "had forgot", replacement: "had forgotten" },
  { ruleId: 'AGR-PRON-SUBJECT-COORD-002', original: "Her and David", replacement: "She and David" },
  { ruleId: 'BC-SVA-COORD-001', original: "has", replacement: "have" },
  { ruleId: 'PREP-SINCE-DURATION-001', original: "since three weeks", replacement: "for three weeks" },
  { ruleId: 'BC-MISSING-APOSTROPHE-001', original: "dont", replacement: "don't" },
  { ruleId: 'PREP-CASE-001', original: "Between you and I", replacement: "Between you and me" },
  { ruleId: 'DET-DOUBLE-COMP-001', original: "more worse", replacement: "worse" },
  { ruleId: 'DET-THAN-001', original: "then", replacement: "than" },
  { ruleId: 'TNS-AUX-PARTICIPLE-001', original: "had knew", replacement: "had known" },
  { ruleId: 'TNS-HAVING-PARTICIPLE-001', original: "Having finish", replacement: "Having finished" },
  { ruleId: 'WORD-WHOS-WHOSE-001', original: "who's", replacement: "whose" },
  { ruleId: 'SYN-PARALLEL-LIST-001', original: "and submitting", replacement: "and submit" },
  { ruleId: 'WORD-WHOSE-WHOS-001', original: "Whose going to", replacement: "Who's going to" },
  { ruleId: 'USAGE-IRREGARDLESS-001', original: "irregardless", replacement: "regardless" },
];

/** Corrected sentences and clean lookalikes that must receive zero applied edits. */
export const COMMITTEE_BUDGET_CONTROLS: string[] = [
  "Neither the director nor the managers were willing to sign off on them.",
  "\"We must fix this before Friday,\" Sarah said, \"or the grant will be lost.\"",
  "The dean, whose signature was missing, approved the budget.",
  "I invited her and David to the meeting.",
  "The team needs to review the figures, and submitting papers is optional.",
];

/**
 * Administrative-meeting passage supplied by the user on 2026-12-31.
 *
 * The supplied "output" corrected 15 sites but retained seven grammatical
 * errors and one tense error that it had turned into a present-tense
 * agreement error:
 *
 *   - "colleagues who work ... and comes" -> "come"
 *   - "participants to understands" -> "to understand"
 *   - "easy to follows" -> "easy to follow"
 *   - "Last Monday, our department organize" -> "organized" (not "organizes")
 *   - "asked everyone to expressing" -> "to express"
 *   - "If the management would communicate" -> "communicated"
 *   - "had reached to several agreements" -> "had reached several agreements"
 *   - "there remains many questions" -> "there remain many questions"
 *
 * The reviewed target below fixes all 22 error sites and pins the complete
 * edit attribution.
 *
 * Three points in the supplied output are defensible and are deliberately
 * left unchanged so the engine does not overcorrect:
 *   - "complained that they have not received": retaining the present
 *     perfect after a past reporting verb is acceptable when the non-receipt
 *     still holds at the time of the meeting.
 *   - "he never experienced": the simple past is grammatical for a past
 *     experience; backshift to the past perfect is optional here.
 *   - "would have fewer difficulties understanding": plural "difficulties"
 *     with a gerund complement is idiomatic and not ungrammatical.
 */

import { PassageEdit } from './passageHardening';

export const ADMINISTRATIVE_MEETING_INPUT = `During the last few years, the nature of professional communication have undergone significant changes. Employees are now expected to communicate with colleagues who works in different countries and comes from different cultural backgrounds.

In many organizations, managers prefers to organize online meetings because they allows employees to save time and reduce travelling costs. Nevertheless, virtual communication sometimes make it more difficult for participants to understands the intentions of their colleagues.

Last Monday, our department organize a meeting to discuss about the new administrative procedures. Everyone were invited to participate, but neither the director nor the employees was fully prepared for the discussion. Several participants complained that they have not received the documents which was supposed to be distributed before the meeting.

The manager asked everyone to expressing their opinions freely. However, some employees was reluctant to speak because they feared that their suggestions might not be taken seriously. One colleague explained that he had been working in the organization since five years, but he never experienced such a complicated administrative process.

If the management would communicate more clearly, employees would have fewer difficulties understanding their responsibilities. It is important for every organization to establish procedures that are both transparent and easy to follows.

The director eventually suggested to create a committee responsible for examining the problems and proposing solutions. He insisted that each department submit their recommendations before the end of the month, and requested that the employees should avoiding unnecessary delays.

By the end of the meeting, we had reached to several agreements. However, there remains many questions that need to be addressed before the new procedures can be implemented successfully.`;

export const ADMINISTRATIVE_MEETING_EXPECTED = `During the last few years, the nature of professional communication has undergone significant changes. Employees are now expected to communicate with colleagues who work in different countries and come from different cultural backgrounds.

In many organizations, managers prefer to organize online meetings because they allow employees to save time and reduce travelling costs. Nevertheless, virtual communication sometimes makes it more difficult for participants to understand the intentions of their colleagues.

Last Monday, our department organized a meeting to discuss the new administrative procedures. Everyone was invited to participate, but neither the director nor the employees were fully prepared for the discussion. Several participants complained that they have not received the documents which were supposed to be distributed before the meeting.

The manager asked everyone to express their opinions freely. However, some employees were reluctant to speak because they feared that their suggestions might not be taken seriously. One colleague explained that he had been working in the organization for five years, but he never experienced such a complicated administrative process.

If the management communicated more clearly, employees would have fewer difficulties understanding their responsibilities. It is important for every organization to establish procedures that are both transparent and easy to follow.

The director eventually suggested creating a committee responsible for examining the problems and proposing solutions. He insisted that each department submit its recommendations before the end of the month, and requested that the employees should avoid unnecessary delays.

By the end of the meeting, we had reached several agreements. However, there remain many questions that need to be addressed before the new procedures can be implemented successfully.`;

export const ADMINISTRATIVE_MEETING_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'have', replacement: 'has' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'works', replacement: 'work' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'comes', replacement: 'come' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'prefers', replacement: 'prefer' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'allows', replacement: 'allow' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'make', replacement: 'makes' },
  { ruleId: 'TNS-TO-INF-001', original: 'understands', replacement: 'understand' },
  { ruleId: 'TNS-PAST-FRAME-001', original: 'organize', replacement: 'organized' },
  { ruleId: 'PREP-TRANS-001', original: 'discuss about', replacement: 'discuss' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'were', replacement: 'was' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'was', replacement: 'were' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'was', replacement: 'were' },
  {
    ruleId: 'VAL-OBJ-TO-INF-001',
    original: 'asked everyone to expressing',
    replacement: 'asked everyone to express',
  },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'was', replacement: 'were' },
  { ruleId: 'PREP-SINCE-DURATION-001', original: 'since five years', replacement: 'for five years' },
  {
    ruleId: 'COND-IF-WOULD-BASE-001',
    original: 'If the management would communicate',
    replacement: 'If the management communicated',
  },
  { ruleId: 'TNS-TO-INF-001', original: 'follows', replacement: 'follow' },
  {
    ruleId: 'VAL-SUGGEST-GERUND-001',
    original: 'suggested to create',
    replacement: 'suggested creating',
  },
  { ruleId: 'AGR-COLLECTIVE-PRON-001', original: 'their', replacement: 'its' },
  { ruleId: 'TNS-AUX-BASE-001', original: 'should avoiding', replacement: 'should avoid' },
  {
    ruleId: 'VAL-REACH-TRANSITIVE-001',
    original: 'reached to several agreements',
    replacement: 'reached several agreements',
  },
  { ruleId: 'AGR-THERE-EXPL-001', original: 'remains', replacement: 'remain' },
];

export const ADMINISTRATIVE_MEETING_CONTROLS = [
  'During the last few years, the nature of professional communication has undergone significant changes.',
  'Employees are expected to communicate with colleagues who work in different countries and come from different cultural backgrounds.',
  'Last Monday, our department organized a meeting to discuss the new administrative procedures.',
  'Last Monday, our department organized a meeting to discuss the new administrative procedures, and everyone was invited.',
  'Everyone was invited to participate, but neither the director nor the employees were fully prepared for the discussion.',
  'The manager asked everyone to express their opinions freely.',
  'If the management communicated more clearly, employees would have fewer difficulties understanding their responsibilities.',
  'It is important for every organization to establish procedures that are both transparent and easy to follow.',
  'By the end of the meeting, we had reached several agreements.',
  'However, there remain many questions that need to be addressed before the new procedures can be implemented successfully.',
  'There remains little evidence for the claim.',
  'If I had more time, I would write a longer paper.',
  'The instructions are easy to follow.',
  'Participants are encouraged to ask questions.',
  'Several participants complained that they have not received the documents.',
  'He had been working in the organization for five years, but he never experienced such a process.',
  'Employees would have fewer difficulties understanding their responsibilities.',
];

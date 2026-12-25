/**
 * Complex agreement, inversion, and morphology passage supplied by the user on 2026-12-24.
 *
 * `COMPLEX_AGREEMENT_INPUT` preserves the six original paragraphs.
 * `COMPLEX_AGREEMENT_EXPECTED` pins the reviewed deterministic target.
 * `COMPLEX_AGREEMENT_EDITS` pins all 52 net applied edits and rule attributions.
 * `COMPLEX_AGREEMENT_CONTROLS` pins corrected sentences and restraint lookalikes.
 */

import { PassageEdit } from './passageHardening';

export const COMPLEX_AGREEMENT_INPUT = `The proportion of students who struggle with grammar are higher than expected, and the effectiveness of these methods depend on training. She is one of the researchers who was cited most often, and he is the only one of them who have published widely. Either the authors or the editor are responsible, and neither the data nor the methods was clear. Two-thirds of the participants was women, and half of the studies was inconclusive.

He asked if could I help, and she wondered whether did they agree. By the time we arrived, they had went home, and I would have went too. If I had of known, I would have stayed. He laid down on the sofa yesterday, and the papers have laid there since. The prize was shared between Sara and I, and the committee thanked she and him.

There were less participants this year, and the amount of errors were smaller. Reading the report carefully, several errors were found. The climate of Tunisia is hotter than Wyoming, and the grammar of Arabic is harder than English. The study aims to describe the errors, analysing their causes, and to suggest remedies. She is intelligent, hard-working, and has a lot of ambition.

The test was difficult, however it was fair, and the results were clear, therefore we proceeded. Being that the data was incomplete, the study was postponed. When I will arrive, I will call you, and if it will rain we will stay. I am knowing the answer, and she is having a car. Each of the variables are significant, and the results was published last year.

The experiment was been conducted in 2020, and the results are consisted of three parts. We can't hardly see any difference, and he didn't say nothing. She carried out it carefully, and he picked up it from the floor. She has broke the record, and he has swam further than anyone. The findings, which was unexpected, has been confirmed by two independent teams.

Whomever wants the report should email me, and I will send it to whoever need it. The teacher, along with her students, were late. Some of the information are outdated, and a lot of the equipment are broken. She is the person which I told you about, and this is the book whose I recommended`;

export const COMPLEX_AGREEMENT_EXPECTED = `The proportion of students who struggle with grammar is higher than expected, and the effectiveness of these methods depends on training. She is one of the researchers who were cited most often, and he is the only one of them who has published widely. Either the authors or the editor is responsible, and neither the data nor the methods were clear. Two-thirds of the participants were women, and half of the studies were inconclusive.

He asked if I could help, and she wondered whether they agreed. By the time we arrived, they had gone home, and I would have gone too. If I had known, I would have stayed. He lay down on the sofa yesterday, and the papers have lain there since. The prize was shared between Sara and me, and the committee thanked her and him.

There were fewer participants this year, and the number of errors was smaller. When the report was read carefully, several errors were found. The climate of Tunisia is hotter than that of Wyoming, and the grammar of Arabic is harder than that of English. The study aims to describe the errors, to analyse their causes, and to suggest remedies. She is intelligent, hard-working, and ambitious.

The test was difficult; however, it was fair, and the results were clear; therefore, we proceeded. Because the data was incomplete, the study was postponed. When I arrive, I will call you, and if it rains we will stay. I know the answer, and she has a car. Each of the variables is significant, and the results were published last year.

The experiment was conducted in 2020, and the results consist of three parts. We can hardly see any difference, and he didn't say anything. She carried it out carefully, and he picked it up from the floor. She has broken the record, and he has swum further than anyone. The findings, which were unexpected, have been confirmed by two independent teams.

Whoever wants the report should email me, and I will send it to whoever needs it. The teacher, along with her students, was late. Some of the information is outdated, and a lot of the equipment is broken. She is the person who I told you about, and this is the book which I recommended.`;

export const COMPLEX_AGREEMENT_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-SINGULAR-001', original: "are", replacement: "is" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "depend", replacement: "depends" },
  { ruleId: 'AGR-ONE-OF-REL-PLURAL-001', original: "who was", replacement: "who were" },
  { ruleId: 'AGR-ONLY-ONE-OF-REL-SING-001', original: "who have", replacement: "who has" },
  { ruleId: 'AGR-OR-NEAREST-001', original: "Either the authors or the editor are", replacement: "Either the authors or the editor is" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "was", replacement: "were" },
  { ruleId: 'AGR-PARTITIVE-NUMBER-001', original: "Two-thirds of the participants was", replacement: "Two-thirds of the participants were" },
  { ruleId: 'AGR-PARTITIVE-NUMBER-001', original: "half of the studies was", replacement: "half of the studies were" },
  { ruleId: 'EMBED-QUESTION-MODAL-ORDER-001', original: "if could I", replacement: "if I could" },
  { ruleId: 'EMBED-QUESTION-DO-DROP-001', original: "whether did they agree", replacement: "whether they agreed" },
  { ruleId: 'MODAL-PERF-IRREG-WENT-001', original: "had went", replacement: "had gone" },
  { ruleId: 'MODAL-PERF-IRREG-WENT-001', original: "have went", replacement: "have gone" },
  { ruleId: 'TNS-AUX-OF-001', original: "had of known", replacement: "had known" },
  { ruleId: 'TNS-LIE-LAY-001', original: "He laid down", replacement: "He lay down" },
  { ruleId: 'TNS-LIE-LAIN-001', original: "have laid there", replacement: "have lain there" },
  { ruleId: 'PRON-OBJ-CASE-001', original: "I", replacement: "me" },
  { ruleId: 'PRON-OBJ-CASE-001', original: "she", replacement: "her" },
  { ruleId: 'DET-FEW-LITTLE-001', original: "less participants", replacement: "fewer participants" },
  { ruleId: 'DET-AMOUNT-NUMBER-001', original: "amount", replacement: "number" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "were", replacement: "was" },
  { ruleId: 'SYN-DANG-PRES-PART-001', original: "Reading the report carefully", replacement: "When the report was read carefully" },
  { ruleId: 'DET-COMPARE-OF-001', original: "than Wyoming", replacement: "than that of Wyoming" },
  { ruleId: 'DET-COMPARE-OF-001', original: "than English", replacement: "than that of English" },
  { ruleId: 'SYN-PARALLEL-TO-INF-001', original: "analysing their causes", replacement: "to analyse their causes" },
  { ruleId: 'SYN-PARALLEL-PRED-ADJ-001', original: "and has a lot of ambition", replacement: "and ambitious" },
  { ruleId: 'PUN-CONJUNCTIVE-ADVERB-001', original: ", however ", replacement: "; however, " },
  { ruleId: 'PUN-CONJUNCTIVE-ADVERB-001', original: ", therefore ", replacement: "; therefore, " },
  { ruleId: 'SUBJ-BEING-THAT-001', original: "Being that", replacement: "Because" },
  { ruleId: 'TNS-FUTURE-TIME-CLAUSE-001', original: "will arrive", replacement: "arrive" },
  { ruleId: 'COND-FUTURE-PROT-001', original: "if it will rain", replacement: "if it rains" },
  { ruleId: 'TNS-STATIVE-PROGRESSIVE-001', original: "I am knowing", replacement: "I know" },
  { ruleId: 'TNS-STATIVE-HAVE-001', original: "she is having a car", replacement: "she has a car" },
  { ruleId: 'AGR-EACH-OF-ARE-001', original: "Each of the variables are", replacement: "Each of the variables is" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "was", replacement: "were" },
  { ruleId: 'TNS-AUX-DOUBLE-BE-001', original: "was been conducted", replacement: "was conducted" },
  { ruleId: 'SYN-CONSIST-ACTIVE-001', original: "are consisted of", replacement: "consist of" },
  { ruleId: 'ADV-HARDLY-NOT-001', original: "can't hardly", replacement: "can hardly" },
  { ruleId: 'DOUBLE-NEG-001', original: "didn't say nothing", replacement: "didn't say anything" },
  { ruleId: 'PRON-PHRASAL-OBJECT-001', original: "carried out it", replacement: "carried it out" },
  { ruleId: 'PRON-PHRASAL-OBJECT-001', original: "picked up it", replacement: "picked it up" },
  { ruleId: 'MODAL-PERF-IRREG-BROKE-001', original: "has broke", replacement: "has broken" },
  { ruleId: 'TNS-AUX-PARTICIPLE-001', original: "has swam", replacement: "has swum" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "was", replacement: "were" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "has", replacement: "have" },
  { ruleId: 'PRON-WHOEVER-SUBJECT-001', original: "Whomever", replacement: "Whoever" },
  { ruleId: 'AGR-WHOEVER-001', original: "whoever need", replacement: "whoever needs" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "were", replacement: "was" },
  { ruleId: 'AGR-PARTITIVE-MASS-001', original: "Some of the information are", replacement: "Some of the information is" },
  { ruleId: 'AGR-PARTITIVE-MASS-001', original: "a lot of the equipment are", replacement: "a lot of the equipment is" },
  { ruleId: 'REL-HUMAN-WHO-001', original: "which", replacement: "who" },
  { ruleId: 'REL-WHOSE-OBJECT-001', original: "whose", replacement: "which" },
  { ruleId: 'PUN-SENTENCE-FINAL-001', original: "recommended", replacement: "recommended." },
];

/** Corrected sentences and clean lookalikes that must receive zero applied edits. */
export const COMPLEX_AGREEMENT_CONTROLS: string[] = [
  "The proportion of students who struggle with grammar is higher than expected.",
  "She is one of the researchers who were cited most often, and he is the only one of them who has published widely.",
  "Either the authors or the editor is responsible, and neither the data nor the methods were clear.",
  "Two-thirds of the participants were women, and half of the studies were inconclusive.",
  "He asked if I could help, and she wondered whether they agreed.",
  "By the time we arrived, they had gone home, and I would have gone too.",
  "If I had known, I would have stayed.",
  "He lay down on the sofa yesterday, and the papers have lain there since.",
  "The prize was shared between Sara and me, and the committee thanked her and him.",
  "There were fewer participants this year, and the number of errors was smaller.",
  "When the report was read carefully, several errors were found.",
  "The climate of Tunisia is hotter than that of Wyoming, and the grammar of Arabic is harder than that of English.",
  "The study aims to describe the errors, to analyse their causes, and to suggest remedies.",
  "She is intelligent, hard-working, and ambitious.",
  "The test was difficult; however, it was fair, and the results were clear; therefore, we proceeded.",
  "Because the data was incomplete, the study was postponed.",
  "When I arrive, I will call you, and if it rains we will stay.",
  "I know the answer, and she has a car.",
  "Each of the variables is significant, and the results were published last year.",
  "The experiment was conducted in 2020, and the results consist of three parts.",
  "We can hardly see any difference, and he didn't say anything.",
  "She carried it out carefully, and he picked it up from the floor.",
  "She has broken the record, and he has swum further than anyone.",
  "The findings, which were unexpected, have been confirmed by two independent teams.",
  "Whoever wants the report should email me, and I will send it to whoever needs it.",
  "The teacher, along with her students, was late.",
  "Some of the information is outdated, and a lot of the equipment is broken.",
  "She is the person who I told you about, and this is the book which I recommended.",
];

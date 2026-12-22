/**
 * 55-error mixed grammar passage supplied by the user on 2026-12-22.
 *
 * `PASSAGE55_INPUT` preserves the six original paragraphs.
 * `PASSAGE55_EXPECTED` is the fully corrected target with paragraph breaks intact.
 * `PASSAGE55_EDITS` pins all 55 net applied edits and their rule attribution.
 * `PASSAGE55_CONTROLS` pins corrected sentences and restraint lookalikes.
 */

import { PassageEdit } from './passageHardening';

export const PASSAGE55_INPUT = `The results of the study shows a clear pattern, and the number of participants have increased. Neither the students nor the supervisor were aware of the problem. A number of researchers has criticised the method, and each of the authors were invited. There is several reasons for this, and there is also many exceptions. Everyone have the right to speak, and nobody are allowed to interrupt.

The book who I borrowed is old, and the man which called me is my uncle. Whom do you think wrote the report? Yesterday I go to the library, and last week she come late. I am living here since 2015, and she is working in this lab since March. Last year I have visited Tunis, and two days ago he has sent the file.

If I would have more time, I would write a longer paper, and if he will come tomorrow, we will begin. Why you rejected the paper? She asked where was the library, and he wondered why did the experiment fail. My brother he is a doctor, and the book which I read it was long. He is teacher, and she works as engineer in a bank. He sings very good, and she runs quick.

He speaks fluently English, and always I drink tea. Although the plan was costly, but the board approved it. Because it rained, so we stayed home. It is need to be revised, and the equipment is broke. She not coming today, and they been working since morning. Its been a long year, and their going to publish soon.

Me and my friend went to the lab, and him and I wrote the report. My sister has thirty years, and my brother have two children. He suggested to go home, and she recommended me to read the book. I am used to work at night, and she is looking forward to see the results. The study was long, it took three years. The aim of this paper is to discussing the problem. There is a few water in the tank.

Write papers in English are difficult for many students. It was so a good paper, and he is not enough qualified. Despite he was tired, he continued, and because of the team was late, we started.`;

export const PASSAGE55_EXPECTED = `The results of the study show a clear pattern, and the number of participants has increased. Neither the students nor the supervisor was aware of the problem. A number of researchers have criticised the method, and each of the authors was invited. There are several reasons for this, and there are also many exceptions. Everyone has the right to speak, and nobody is allowed to interrupt.

The book that I borrowed is old, and the man who called me is my uncle. Who do you think wrote the report? Yesterday I went to the library, and last week she came late. I have been living here since 2015, and she has been working in this lab since March. Last year I visited Tunis, and two days ago he sent the file.

If I had more time, I would write a longer paper, and if he comes tomorrow, we will begin. Why did you reject the paper? She asked where the library was, and he wondered why the experiment failed. My brother is a doctor, and the book which I read was long. He is a teacher, and she works as an engineer in a bank. He sings very well, and she runs quickly.

He speaks English fluently, and I always drink tea. Although the plan was costly, the board approved it. Because it rained, we stayed home. It needs to be revised, and the equipment is broken. She is not coming today, and they have been working since morning. It's been a long year, and they're going to publish soon.

My friend and I went to the lab, and he and I wrote the report. My sister is thirty years old, and my brother has two children. He suggested going home, and she recommended that I read the book. I am used to working at night, and she is looking forward to seeing the results. The study was long; it took three years. The aim of this paper is to discuss the problem. There is a little water in the tank.

Writing papers in English is difficult for many students. It was such a good paper, and he is not qualified enough. Although he was tired, he continued, and because the team was late, we started.`;

export const PASSAGE55_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-PLURAL-001', original: "shows", replacement: "show" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "have", replacement: "has" },
  { ruleId: 'AGR-NEITHER-NOR-001', original: "Neither the students nor the supervisor were", replacement: "Neither the students nor the supervisor was" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "has", replacement: "have" },
  { ruleId: 'AGR-EACH-OF-WERE-001', original: "each of the authors were", replacement: "each of the authors was" },
  { ruleId: 'AGR-THERE-IS-PLUR-001', original: "There is several reasons", replacement: "There are several reasons" },
  { ruleId: 'AGR-THERE-IS-QUANT-PLURAL-001', original: "there is also many exceptions", replacement: "there are also many exceptions" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "have", replacement: "has" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "are", replacement: "is" },
  { ruleId: 'REL-PRON-THING-001', original: "book who", replacement: "book that" },
  { ruleId: 'REL-HUMAN-WHO-001', original: "which", replacement: "who" },
  { ruleId: 'AGR-PRON-CASE-001', original: "Whom", replacement: "Who" },
  { ruleId: 'TNS-PAST-FRAME-001', original: "go", replacement: "went" },
  { ruleId: 'TNS-PAST-FRAME-001', original: "come", replacement: "came" },
  { ruleId: 'TNS-PRESENT-PERFECT-PROGRESSIVE-001', original: "I am living", replacement: "I have been living" },
  { ruleId: 'TNS-PRESENT-PERFECT-PROGRESSIVE-001', original: "she is working", replacement: "she has been working" },
  { ruleId: 'TNS-PRESENT-PERFECT-PAST-001', original: "have visited", replacement: "visited" },
  { ruleId: 'TNS-PRESENT-PERFECT-PAST-001', original: "has sent", replacement: "sent" },
  { ruleId: 'COND-IF-WOULD-HAVE-001', original: "If I would have", replacement: "If I had" },
  { ruleId: 'COND-IF-WILL-PRESENT-001', original: "if he will come", replacement: "if he comes" },
  { ruleId: 'SYN-WH-QUESTION-DO-001', original: "Why you rejected the paper?", replacement: "Why did you reject the paper?" },
  { ruleId: 'EMBED-QUESTION-REPORTED-001', original: "where was the library", replacement: "where the library was" },
  { ruleId: 'EMBED-QUESTION-REPORTED-001', original: "why did the experiment fail", replacement: "why the experiment failed" },
  { ruleId: 'SYN-RESUMPTIVE-SUBJECT-001', original: "My brother he is", replacement: "My brother is" },
  { ruleId: 'SYN-RESUMPTIVE-001', original: "it ", replacement: "" },
  { ruleId: 'ART-MISSING-INDEFINITE-PROFESSION-001', original: "He is teacher", replacement: "He is a teacher" },
  { ruleId: 'ART-MISSING-INDEFINITE-PROFESSION-002', original: "as engineer", replacement: "as an engineer" },
  { ruleId: 'ADV-GOOD-WELL-001', original: "sings very good", replacement: "sings very well" },
  { ruleId: 'ADV-FLAT-MANNER-001', original: "runs quick", replacement: "runs quickly" },
  { ruleId: 'WORD-ORDER-ADVERB-OBJECT-001', original: "speaks fluently English", replacement: "speaks English fluently" },
  { ruleId: 'WORD-ORDER-FREQ-ADVERB-001', original: "and always I ", replacement: "and I always " },
  { ruleId: 'SYN-CORRELATIVE-BUT-001', original: "Although the plan was costly, but", replacement: "Although the plan was costly," },
  { ruleId: 'SYN-CORRELATIVE-SO-001', original: "Because it rained, so", replacement: "Because it rained," },
  { ruleId: 'SYN-IT-IS-NEED-001', original: "It is need to be", replacement: "It needs to be" },
  { ruleId: 'MODAL-PERF-IRREG-BROKE-001', original: "is broke", replacement: "is broken" },
  { ruleId: 'SYN-AUX-MISSING-NEG-001', original: "She not coming", replacement: "She is not coming" },
  { ruleId: 'SYN-AUX-MISSING-PERFECT-001', original: "they been working", replacement: "they have been working" },
  { ruleId: 'BC-CONTRACTION-ITS-001', original: "Its", replacement: "It's" },
  { ruleId: 'BC-CONTRACTION-THEYRE-001', original: "their going to", replacement: "they're going to" },
  { ruleId: 'AGR-PRON-SUBJECT-COORD-001', original: "Me and my friend", replacement: "My friend and I" },
  { ruleId: 'AGR-PRON-SUBJECT-COORD-003', original: "him and I", replacement: "he and I" },
  { ruleId: 'VAL-AGE-001', original: "has thirty years", replacement: "is thirty years old" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "have", replacement: "has" },
  { ruleId: 'VAL-SUGGEST-GERUND-001', original: "suggested to go", replacement: "suggested going" },
  { ruleId: 'VAL-SUGGEST-TO-001', original: "recommended me to read", replacement: "recommended that I read" },
  { ruleId: 'VAL-BE-USED-TO-GERUND-001', original: "I am used to work", replacement: "I am used to working" },
  { ruleId: 'PREP-TO-GERUND-001', original: "looking forward to see", replacement: "looking forward to seeing" },
  { ruleId: 'SYN-COMMA-SPLICE-001', original: ",", replacement: ";" },
  { ruleId: 'SYN-INFINITIVE-GERUND-001', original: "is to discussing", replacement: "is to discuss" },
  { ruleId: 'DET-FEW-LITTLE-001', original: "few water", replacement: "little water" },
  { ruleId: 'SYN-GERUND-SUBJECT-001', original: "Write papers in English are", replacement: "Writing papers in English is" },
  { ruleId: 'DET-SO-SUCH-001', original: "so a good paper", replacement: "such a good paper" },
  { ruleId: 'WORD-ORDER-NOT-ENOUGH-001', original: "not enough qualified", replacement: "not qualified enough" },
  { ruleId: 'SYN-DESPITE-CLAUSE-001', original: "Despite he was", replacement: "Although he was" },
  { ruleId: 'SYN-BECAUSE-OF-CLAUSE-001', original: "because of the team was", replacement: "because the team was" },
];

/** Corrected sentences and clean lookalikes that must receive zero applied edits. */
export const PASSAGE55_CONTROLS: string[] = [
  ...PASSAGE55_EXPECTED.split(/(?<=[.!?])\s+/),
  'Neither the supervisor nor the students were aware of the problem.',
  'Neither the students nor the supervisors were aware of the problem.',
  'Each of the participants has been invited.',
  'Although he was tired, he continued.',
  'Because it rained, we stayed home.',
  'It needs to be revised.',
  'There is a little water in the tank.',
];

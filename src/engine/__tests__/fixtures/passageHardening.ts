/**
 * Ten-paragraph university passage hardening fixture.
 *
 * `PASSAGE_INPUT` is the original user-supplied passage. `PASSAGE_EXPECTED`
 * is the fully corrected target from docs/PLAN-PASSAGE-HARDENING.md section 3,
 * not the partial output pasted in the request. `PASSAGE_EDITS` records the
 * expected net applied edits for rule attribution. `PASSAGE_CONTROLS` pins
 * corrected sentences and P0 lookalikes that must stay untouched.
 */

export interface PassageEdit {
  ruleId: string;
  original: string;
  replacement: string;
}

export const PASSAGE_INPUT = `Yesterday, I go to the university earlier than usual because I have an important meeting with a professor who teach several language courses. When I arrived, there was many students waiting outside the classroom, and each of them were complaining about the changes that has been made to the academic schedule.

Neither the professor nor his assistants was aware that the meeting have been postponed. One of the students told me that he don't understand why the administration had decided changing the examination dates without informing nobody. I asked him what did he think about the situation, but he refused answering my question.

Although I had studied English since ten years, I still find some grammatical structures difficult to understand. My colleague, who I met him last semester, suggested me to read more academic articles. He also advised that I should to practice writing every day.

There are less opportunities for students who does not have access to modern educational technologies. Every student should bring their identification card, and no one are allowed to enter the building without it. The number of students who attends the course have increased considerably during the last two years.

If I would have known about the meeting earlier, I will have prepared a detailed presentation. However, I was too busy to attending another conference, which was organized by an institution that its main objective is to promote international cooperation.

The professor explained us that the research findings were more better than those of the previous study. He said that the results were enough significant to justify further investigations, although the methodology was not as reliable than we had expected.

I have visited this university three years ago, and I am knowing many of the professors who works there. One of them asked me where was I working before I joined the university. I explained that I used to working in a research center where I was responsible of coordinating several international projects.

Despite of the difficulties, the students managed completing their assignments before the deadline. Some of them preferred to work independently, while others insisted to collaborate with their classmates. The professor encouraged them not giving up, even when the tasks seemed more harder than they actually were.

At the end of the meeting, everybody were satisfied with the decisions that had been taken. The professor promised that he will send us the documents as soon as he would return to his office. He also reminded us that it was important that every participant submits their report before Friday.

I left the university feeling that I have learned many useful things, but I was wondering whether the experience would have been different if I would have participated in the meeting earlier.`;

export const PASSAGE_EXPECTED = `Yesterday, I went to the university earlier than usual because I had an important meeting with a professor who teaches several language courses. When I arrived, there were many students waiting outside the classroom, and each of them was complaining about the changes that had been made to the academic schedule.

Neither the professor nor his assistants were aware that the meeting had been postponed. One of the students told me that he didn't understand why the administration had decided to change the examination dates without informing anybody. I asked him what he thought about the situation, but he refused to answer my question.

Although I had studied English for ten years, I still find some grammatical structures difficult to understand. My colleague, who I met last semester, suggested that I read more academic articles. He also advised that I should practice writing every day.

There are fewer opportunities for students who do not have access to modern educational technologies. Every student should bring their identification card, and no one is allowed to enter the building without it. The number of students who attend the course has increased considerably during the last two years.

If I had known about the meeting earlier, I would have prepared a detailed presentation. However, I was too busy to attend another conference, which was organized by an institution whose main objective is to promote international cooperation.

The professor explained to us that the research findings were better than those of the previous study. He said that the results were significant enough to justify further investigations, although the methodology was not as reliable as we had expected.

I visited this university three years ago, and I know many of the professors who work there. One of them asked me where I was working before I joined the university. I explained that I used to work in a research center where I was responsible for coordinating several international projects.

Despite the difficulties, the students managed to complete their assignments before the deadline. Some of them preferred to work independently, while others insisted on collaborating with their classmates. The professor encouraged them not to give up, even when the tasks seemed harder than they actually were.

At the end of the meeting, everybody was satisfied with the decisions that had been taken. The professor promised that he would send us the documents as soon as he returned to his office. He also reminded us that it was important that every participant submit their report before Friday.

I left the university feeling that I had learned many useful things, but I was wondering whether the experience would have been different if I had participated in the meeting earlier.`;

export const PASSAGE_EDITS: PassageEdit[] = [
  { ruleId: 'TNS-PAST-FRAME-001', original: 'go', replacement: 'went' },
  { ruleId: 'TNS-PAST-FRAME-HAVE-001', original: 'have', replacement: 'had' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'teach', replacement: 'teaches' },
  { ruleId: 'AGR-THERE-WAS-PLUR-001', original: 'there was many students', replacement: 'there were many students' },
  { ruleId: 'AGR-EACH-OF-PRON-001', original: 'each of them were', replacement: 'each of them was' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'has', replacement: 'have' },
  { ruleId: 'TNS-RELATIVE-PAST-PERFECT-001', original: 'have', replacement: 'had' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'was', replacement: 'were' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'have', replacement: 'has' },
  { ruleId: 'TNS-REPORTED-PERFECT-001', original: 'has been', replacement: 'had been' },
  { ruleId: 'TNS-REPORTED-DONT-001', original: "don't", replacement: "didn't" },
  { ruleId: 'VAL-TO-INF-GERUND-001', original: 'decided changing', replacement: 'decided to change' },
  { ruleId: 'DET-DOUBLE-NEG-WITHOUT-001', original: 'without informing nobody', replacement: 'without informing anybody' },
  { ruleId: 'EMBED-QUESTION-REPORTED-001', original: 'what did he think', replacement: 'what he thought' },
  { ruleId: 'VAL-TO-INF-GERUND-001', original: 'refused answering', replacement: 'refused to answer' },
  { ruleId: 'PREP-SINCE-DURATION-001', original: 'since ten years', replacement: 'for ten years' },
  { ruleId: 'SYN-RESUMPTIVE-001', original: 'him ', replacement: '' },
  { ruleId: 'VAL-SUGGEST-TO-001', original: 'suggested me to read', replacement: 'suggested that I read' },
  { ruleId: 'MODAL-BARE-INF-001', original: 'should to practice', replacement: 'should practice' },
  { ruleId: 'DET-FEW-LITTLE-001', original: 'less opportunities', replacement: 'fewer opportunities' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'does', replacement: 'do' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'are', replacement: 'is' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'attends', replacement: 'attend' },
  { ruleId: 'AGR-HEAD-001', original: 'have', replacement: 'has' },
  { ruleId: 'COND-PAST-HYPO-001', original: 'If I would have known', replacement: 'If I had known' },
  { ruleId: 'COND-APODOSIS-WILL-001', original: 'will', replacement: 'would' },
  { ruleId: 'VAL-TOO-TO-INF-001', original: 'too busy to attending', replacement: 'too busy to attend' },
  { ruleId: 'PRON-WHOSE-REL-001', original: 'that its', replacement: 'whose' },
  { ruleId: 'BC-PREP-EXPLAIN-TO-001', original: 'explained us', replacement: 'explained to us' },
  { ruleId: 'DET-DOUBLE-COMP-001', original: 'more better', replacement: 'better' },
  { ruleId: 'WORD-ORDER-ENOUGH-002', original: 'were enough significant', replacement: 'were significant enough' },
  { ruleId: 'DET-AS-AS-001', original: 'as reliable than', replacement: 'as reliable as' },
  { ruleId: 'TNS-PRESENT-PERFECT-PAST-001', original: 'have visited', replacement: 'visited' },
  { ruleId: 'TNS-STATIVE-PROGRESSIVE-001', original: 'I am knowing', replacement: 'I know' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'works', replacement: 'work' },
  { ruleId: 'EMBED-QUESTION-INVERSION-002', original: 'asked me where was I', replacement: 'asked me where I was' },
  { ruleId: 'TNS-TO-INF-001', original: 'used to working', replacement: 'used to work' },
  { ruleId: 'PREP-RESPONSIBLE-OF-001', original: 'responsible of', replacement: 'responsible for' },
  { ruleId: 'PREP-DESPITE-OF-001', original: 'Despite of', replacement: 'Despite' },
  { ruleId: 'VAL-TO-INF-GERUND-001', original: 'managed completing', replacement: 'managed to complete' },
  { ruleId: 'VAL-INSIST-ON-GERUND-001', original: 'insisted to collaborate', replacement: 'insisted on collaborating' },
  { ruleId: 'VAL-OBJ-TO-INF-001', original: 'encouraged them not giving', replacement: 'encouraged them not to give' },
  { ruleId: 'DET-DOUBLE-COMP-001', original: 'more harder', replacement: 'harder' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'were', replacement: 'was' },
  { ruleId: 'TNS-REPORTED-FUTURE-001', original: 'will', replacement: 'would' },
  { ruleId: 'TNS-TEMPORAL-WOULD-PAST-001', original: 'would return', replacement: 'returned' },
  { ruleId: 'SUBJ-MAND-VERB-001', original: 'submits', replacement: 'submit' },
  { ruleId: 'TNS-PAST-FRAME-PERFECT-001', original: 'have', replacement: 'had' },
  { ruleId: 'COND-PAST-HYPO-001', original: 'if I would have participated', replacement: 'if I had participated' },
];

/** P0 lookalikes that must receive zero applied edits. */
export const PASSAGE_P0_CONTROLS: string[] = [
  'She has several language courses.',
  'He said that the research findings were better.',
  'He said that it was important.',
  'His earnings were high.',
  'The professor explained that the results were significant.',
  'He asked me where I was working.',
];

/** Corrected sentences plus P0 lookalikes; all must stay unchanged. */
export const PASSAGE_CONTROLS: string[] = [
  ...PASSAGE_P0_CONTROLS,
  ...PASSAGE_EXPECTED.split(/(?<=[.!?])\s+/),
];

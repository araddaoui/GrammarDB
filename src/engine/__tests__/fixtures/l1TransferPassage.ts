/**
 * L1-transfer passage supplied by the user on 2026-12-24.
 *
 * `L1_TRANSFER_INPUT` preserves the six original paragraphs.
 * `L1_TRANSFER_EXPECTED` pins the reviewed deterministic target.
 * `L1_TRANSFER_EDITS` pins all 71 net applied edits and rule attributions.
 * `L1_TRANSFER_CONTROLS` pins corrected sentences and restraint lookalikes.
 */

import { PassageEdit } from './passageHardening';

export const L1_TRANSFER_INPUT = `My brother he is student at the university, and his wife she is doctor. The weather very hot in summer, and the students tired after class. I have twenty-five years, and my sister have twenty. We are Monday today, and he is here since three days. The book that I read it was long, and the man whom I met him is my uncle.

She lives in a house big near a river beautiful. The life is difficult, and we need the patience and the education to succeed. She entered in the room, answered to the question, and listened the teacher. He explained me the rule and told that I should practise. It exists many reasons, and have several solutions.

I am agree with you, but I am not sure to understand all the details. She can to speak three languages, and she want to learn a fourth. Yesterday we have visited the museum, and we are staying there two hours. The informations are useful, and the equipments are old. It depends of the teacher, and I am interested to learn more.

My cousin is married with an engineer, and she is afraid from flying. He is good in mathematics and angry on his teacher. We met in Monday at the morning, and the exam is at 15 March. What you want to study, and where you will live? He doesn't can drive, and nobody don't know why.

If he will study hard, he can to succeed, and when he will finish he will travel. The childs play outside, and each teachers watch them. He go to school every day, and she work in a bank. Ali and Sara is friends, and they was happy. I didn't saw him, and she didn't knew the answer.

My friend and me are studying together, and we help each other. The teacher gave to us many homeworks, and we must to do them until Friday. He asked me where do I live, and I said him that I live in a small village. It is a very interesting book, and I am very interesting in it. She is more intelligent that her brother, and he is the more tall in the family. He advised me stop drinking, and she suggested me to take a rest.`;

export const L1_TRANSFER_EXPECTED = `My brother is a student at the university, and his wife is a doctor. The weather is very hot in summer, and the students are tired after class. I am twenty-five years old, and my sister is twenty. It is Monday today, and he is here for three days. The book that I read was long, and the man whom I met is my uncle.

She lives in a big house near a beautiful river. Life is difficult, and we need patience and education to succeed. She entered the room, answered the question, and listened to the teacher. He explained to me the rule and told me that I should practise. There are many reasons, and there are several solutions.

I agree with you, but I am not sure I understand all the details. She can speak three languages, and she wants to learn a fourth. Yesterday we visited the museum, and we stayed there for two hours. The information is useful, and the equipment is old. It depends on the teacher, and I am interested in learning more.

My cousin is married to an engineer, and she is afraid of flying. He is good at mathematics and angry with his teacher. We met on Monday in the morning, and the exam is on 15 March. What do you want to study, and where will you live? He can't drive, and nobody knows why.

If he studies hard, he can succeed, and when he finishes he will travel. The children play outside, and each teacher watches them. He goes to school every day, and she works in a bank. Ali and Sara are friends, and they were happy. I didn't see him, and she didn't know the answer.

My friend and I are studying together, and we help each other. The teacher gave us a lot of homework, and we must do it by Friday. He asked me where I live, and I told him that I live in a small village. It is a very interesting book, and I am very interested in it. She is more intelligent than her brother, and he is the tallest in the family. He advised me to stop drinking, and she suggested that I take a rest.`;

export const L1_TRANSFER_EDITS: PassageEdit[] = [
  { ruleId: 'SYN-RESUMPTIVE-SUBJECT-001', original: "My brother he is", replacement: "My brother is" },
  { ruleId: 'ART-MISSING-INDEFINITE-PROFESSION-001', original: "student", replacement: "a student" },
  { ruleId: 'SYN-RESUMPTIVE-SUBJECT-001', original: "his wife she is", replacement: "his wife is" },
  { ruleId: 'ART-MISSING-INDEFINITE-PROFESSION-001', original: "doctor", replacement: "a doctor" },
  { ruleId: 'SYN-MISSING-COPULA-001', original: "The weather very hot", replacement: "The weather is very hot" },
  { ruleId: 'SYN-MISSING-COPULA-001', original: "the students tired", replacement: "the students are tired" },
  { ruleId: 'VAL-AGE-001', original: "have twenty-five years", replacement: "am twenty-five years old" },
  { ruleId: 'VAL-AGE-ELLIPSIS-001', original: "have", replacement: "is" },
  { ruleId: 'PRON-IT-DAY-001', original: "We are Monday today", replacement: "It is Monday today" },
  { ruleId: 'PREP-SINCE-DURATION-001', original: "since three days", replacement: "for three days" },
  { ruleId: 'SYN-RESUMPTIVE-001', original: "it ", replacement: "" },
  { ruleId: 'SYN-RESUMPTIVE-001', original: "him ", replacement: "" },
  { ruleId: 'ADJ-PRE-MODIFIER-ORDER-001', original: "a house big", replacement: "a big house" },
  { ruleId: 'ADJ-PRE-MODIFIER-ORDER-001', original: "a river beautiful", replacement: "a beautiful river" },
  { ruleId: 'ART-ABSTRACT-MASS-001', original: "The life is", replacement: "Life is" },
  { ruleId: 'ART-GENERIC-ZERO-001', original: "the patience", replacement: "patience" },
  { ruleId: 'ART-GENERIC-ZERO-001', original: "the education", replacement: "education" },
  { ruleId: 'PREP-TRANS-ENTER-001', original: "entered in the room", replacement: "entered the room" },
  { ruleId: 'PREP-TRANS-ANSWER-001', original: "answered to the question", replacement: "answered the question" },
  { ruleId: 'VAL-LISTEN-TO-001', original: "listened the teacher", replacement: "listened to the teacher" },
  { ruleId: 'BC-PREP-EXPLAIN-TO-001', original: "explained me", replacement: "explained to me" },
  { ruleId: 'VAL-TELL-OBJECT-001', original: "told that", replacement: "told me that" },
  { ruleId: 'SYN-EXISTENTIAL-IT-001', original: "It exists many reasons", replacement: "There are many reasons" },
  { ruleId: 'SYN-EXISTENTIAL-IT-001', original: "and have several solutions", replacement: "and there are several solutions" },
  { ruleId: 'SYN-BE-AGREE-001', original: "am agree", replacement: "agree" },
  { ruleId: 'SYN-SURE-INFINITIVE-001', original: "I am not sure to understand", replacement: "I am not sure I understand" },
  { ruleId: 'MODAL-BARE-INF-001', original: "can to speak", replacement: "can speak" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "want", replacement: "wants" },
  { ruleId: 'TNS-PRESENT-PERFECT-PAST-001', original: "have visited", replacement: "visited" },
  { ruleId: 'TNS-PAST-DURATION-001', original: "are staying there two hours", replacement: "stayed there for two hours" },
  { ruleId: 'BC-MASS-PLURAL-001', original: "informations", replacement: "information" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "are", replacement: "is" },
  { ruleId: 'BC-MASS-PLURAL-001', original: "equipments", replacement: "equipment" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "are", replacement: "is" },
  { ruleId: 'PREP-DEPEND-OF-001', original: "depends of", replacement: "depends on" },
  { ruleId: 'VAL-INTERESTED-IN-GERUND-001', original: "interested to learn", replacement: "interested in learning" },
  { ruleId: 'BC-PREP-MARRIED-TO-001', original: "married with", replacement: "married to" },
  { ruleId: 'BC-PREP-AFRAID-OF-001', original: "afraid from", replacement: "afraid of" },
  { ruleId: 'BC-PREP-GOOD-AT-001', original: "good in mathematics", replacement: "good at mathematics" },
  { ruleId: 'PREP-ANGRY-WITH-001', original: "angry on", replacement: "angry with" },
  { ruleId: 'PREP-TIME-ON-DAY-001', original: "in Monday", replacement: "on Monday" },
  { ruleId: 'PREP-TIME-IN-MORNING-001', original: "at the morning", replacement: "in the morning" },
  { ruleId: 'PREP-TIME-MONTH-DAY-001', original: "at 15 March", replacement: "on 15 March" },
  { ruleId: 'SYN-WH-QUESTION-DO-001', original: "What you want", replacement: "What do you want" },
  { ruleId: 'SYN-WH-QUESTION-INVERSION-001', original: "where you will live", replacement: "where will you live" },
  { ruleId: 'MODAL-DO-CAN-001', original: "doesn't can", replacement: "can't" },
  { ruleId: 'AGR-NEG-NOBODY-001', original: "nobody don't know", replacement: "nobody knows" },
  { ruleId: 'COND-IF-WILL-PRESENT-001', original: "If he will study", replacement: "If he studies" },
  { ruleId: 'MODAL-BARE-INF-001', original: "can to succeed", replacement: "can succeed" },
  { ruleId: 'TNS-FUTURE-TIME-CLAUSE-001', original: "will finish", replacement: "finishes" },
  { ruleId: 'NUM-IRREG-PLURAL-CHILDREN-001', original: "childs", replacement: "children" },
  { ruleId: 'DET-EACH-SINGULAR-001', original: "each teachers watch", replacement: "each teacher watches" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "go", replacement: "goes" },
  { ruleId: 'BC-SVA-SINGULAR-001', original: "work", replacement: "works" },
  { ruleId: 'BC-SVA-COORD-001', original: "is", replacement: "are" },
  { ruleId: 'BC-SVA-PLURAL-001', original: "was", replacement: "were" },
  { ruleId: 'MODAL-DID-SAW-001', original: "didn't saw", replacement: "didn't see" },
  { ruleId: 'AUX-DO-KNOW-001', original: "didn't knew", replacement: "didn't know" },
  { ruleId: 'PRON-SUBJ-COORD-001', original: "My friend and me are", replacement: "My friend and I are" },
  { ruleId: 'PREP-DATIVE-GIVE-001', original: "gave to us", replacement: "gave us" },
  { ruleId: 'NOUN-MASS-HOMEWORK-001', original: "many homeworks", replacement: "a lot of homework" },
  { ruleId: 'MODAL-BARE-INF-001', original: "must to do", replacement: "must do" },
  { ruleId: 'PRON-HOMEWORK-IT-001', original: "them", replacement: "it" },
  { ruleId: 'PREP-UNTIL-BY-001', original: "until Friday", replacement: "by Friday" },
  { ruleId: 'EMBED-QUESTION-REPORTED-001', original: "where do I live", replacement: "where I live" },
  { ruleId: 'VAL-SAY-TELL-001', original: "said him", replacement: "told him" },
  { ruleId: 'ADJ-INTERESTED-001', original: "I am very interesting in", replacement: "I am very interested in" },
  { ruleId: 'DET-THAN-001', original: "more intelligent that", replacement: "more intelligent than" },
  { ruleId: 'ADJ-SUPERLATIVE-MORE-001', original: "the more tall in the family", replacement: "the tallest in the family" },
  { ruleId: 'VAL-ADVISE-TO-001', original: "advised me stop", replacement: "advised me to stop" },
  { ruleId: 'VAL-SUGGEST-TO-001', original: "suggested me to take", replacement: "suggested that I take" },
];

/** Corrected sentences and clean lookalikes that must receive zero applied edits. */
export const L1_TRANSFER_CONTROLS: string[] = [
  "My brother is a student at the university, and his wife is a doctor.",
  "I am twenty-five years old, and my sister is twenty.",
  "It is Monday today, and he has been here for three days.",
  "She lives in a big house near a beautiful river.",
  "Life is difficult, and we need patience and education to succeed.",
  "She entered the room, answered the question, and listened to the teacher.",
  "There are many reasons, and there are several solutions.",
  "Yesterday we visited the museum, and we stayed there for two hours.",
  "It depends on the teacher, and I am interested in learning more.",
  "We met on Monday in the morning, and the exam is on 15 March.",
  "What do you want to study, and where will you live?",
  "He can't drive, and nobody knows why.",
  "The children play outside, and each teacher watches them.",
  "Ali and Sara are friends, and they were happy.",
  "My friend and I are studying together, and we help each other.",
  "The teacher gave us a lot of homework, and we must do it by Friday.",
  "The teacher gave us many assignments, and we must do them by Friday.",
  "It is a very interesting book, and I am very interested in it.",
  "She is more intelligent than her brother, and he is the tallest in the family.",
  "He advised me to stop drinking, and she suggested that I take a rest.",
];

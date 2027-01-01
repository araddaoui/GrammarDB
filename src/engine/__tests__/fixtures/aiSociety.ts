/**
 * AI-and-society passage supplied by the user on 2027-01-01.
 *
 * The supplied "output" corrected 15 sites but retained nine errors:
 *
 *   - "Others believes" -> "Others believe"
 *   - "allowed replacing" -> "allowed to replace"
 *   - "where ethical considerations plays" -> "play"
 *   - "did not examined" -> "did not examine"
 *   - "If educational institutions will introduce" -> "introduce"
 *   - "necessary that universities develops" -> "develop"
 *   - "others argues" -> "others argue"
 *   - "in order to ensuring" -> "in order to ensure"
 *   - "Unless appropriate measures will be taken" -> "are taken"
 *
 * The reviewed target below fixes all 24 error sites and pins the complete
 * edit attribution. The corrected target is also a fixed point.
 */

import { PassageEdit } from './passageHardening';

export const AI_SOCIETY_INPUT = `Artificial intelligence are increasingly becoming an essential component of contemporary societies. Its applications have expanded into areas such as education, healthcare, scientific research, and public administration. Nevertheless, the rapid development of these technologies have raised several questions concerning their social and ethical implications.

Some researchers argues that artificial intelligence can improve the quality of education by providing students with personalized learning experiences. Others believes that excessive dependence on automated systems may reduces the capacity of learners to think independently.

One of the most important questions is whether these technologies should be allowed replacing human judgment in situations where ethical considerations plays a central role. Although machines can processes enormous amounts of data, they does not necessarily understand the social contexts in which decisions are made.

A recent study which its findings were published in an international journal have demonstrated that students who uses AI tools regularly tends to complete their assignments more quickly. However, the researchers did not examined whether these students had actually developed better analytical skills.

If educational institutions will introduce AI systems without establishing appropriate guidelines, they may exposes students to serious academic and ethical problems. It is therefore necessary that universities develops clear policies governing the use of these technologies.

There is also an increasing concern about the effects of artificial intelligence on employment. Many workers fears that their jobs will be replaced by automated systems, while others argues that new professions will emerges as a consequence of technological progress.

In my opinion, the question is not whether artificial intelligence are beneficial or harmful, but rather how societies can uses it responsibly. Governments, universities, and private organizations must work together in order to ensuring that technological progress serves the interests of the public.

Unless appropriate measures will be taken, the benefits of these innovations might not be equally distributed among all members of society.`;

export const AI_SOCIETY_EXPECTED = `Artificial intelligence is increasingly becoming an essential component of contemporary societies. Its applications have expanded into areas such as education, healthcare, scientific research, and public administration. Nevertheless, the rapid development of these technologies has raised several questions concerning their social and ethical implications.

Some researchers argue that artificial intelligence can improve the quality of education by providing students with personalized learning experiences. Others believe that excessive dependence on automated systems may reduce the capacity of learners to think independently.

One of the most important questions is whether these technologies should be allowed to replace human judgment in situations where ethical considerations play a central role. Although machines can process enormous amounts of data, they do not necessarily understand the social contexts in which decisions are made.

A recent study whose findings were published in an international journal has demonstrated that students who use AI tools regularly tend to complete their assignments more quickly. However, the researchers did not examine whether these students had actually developed better analytical skills.

If educational institutions introduce AI systems without establishing appropriate guidelines, they may expose students to serious academic and ethical problems. It is therefore necessary that universities develop clear policies governing the use of these technologies.

There is also an increasing concern about the effects of artificial intelligence on employment. Many workers fear that their jobs will be replaced by automated systems, while others argue that new professions will emerge as a consequence of technological progress.

In my opinion, the question is not whether artificial intelligence is beneficial or harmful, but rather how societies can use it responsibly. Governments, universities, and private organizations must work together in order to ensure that technological progress serves the interests of the public.

Unless appropriate measures are taken, the benefits of these innovations might not be equally distributed among all members of society.`;

export const AI_SOCIETY_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'are', replacement: 'is' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'have', replacement: 'has' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'argues', replacement: 'argue' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'believes', replacement: 'believe' },
  { ruleId: 'TNS-AUX-BASE-001', original: 'may reduces', replacement: 'may reduce' },
  {
    ruleId: 'VAL-TO-INF-GERUND-001',
    original: 'be allowed replacing',
    replacement: 'be allowed to replace',
  },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'plays', replacement: 'play' },
  { ruleId: 'TNS-AUX-BASE-001', original: 'can processes', replacement: 'can process' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'does', replacement: 'do' },
  { ruleId: 'PRON-WHOSE-REL-001', original: 'which its', replacement: 'whose' },
  { ruleId: 'AGR-REL-INTERVENING-001', original: 'have', replacement: 'has' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'uses', replacement: 'use' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'tends', replacement: 'tend' },
  {
    ruleId: 'TNS-DO-SUPPORT-BASE-001',
    original: 'did not examined',
    replacement: 'did not examine',
  },
  {
    ruleId: 'COND-IF-WILL-PRESENT-001',
    original: 'If educational institutions will introduce',
    replacement: 'If educational institutions introduce',
  },
  { ruleId: 'TNS-AUX-BASE-001', original: 'may exposes', replacement: 'may expose' },
  { ruleId: 'SUBJ-MAND-VERB-001', original: 'develops', replacement: 'develop' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'fears', replacement: 'fear' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'argues', replacement: 'argue' },
  { ruleId: 'TNS-AUX-BASE-001', original: 'will emerges', replacement: 'will emerge' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'are', replacement: 'is' },
  { ruleId: 'TNS-AUX-BASE-001', original: 'can uses', replacement: 'can use' },
  {
    ruleId: 'TNS-TO-INF-001',
    original: 'order to ensuring',
    replacement: 'order to ensure',
  },
  {
    ruleId: 'TNS-FUTURE-TIME-CLAUSE-001',
    original: 'will be',
    replacement: 'are',
  },
];

export const AI_SOCIETY_CONTROLS = [
  'Others believe that excessive dependence on automated systems may reduce the capacity of learners to think independently.',
  'One of the most important questions is whether these technologies should be allowed to replace human judgment in situations where ethical considerations play a central role.',
  'However, the researchers did not examine whether these students had actually developed better analytical skills.',
  'If educational institutions introduce AI systems without establishing appropriate guidelines, they may expose students to serious academic and ethical problems.',
  'It is therefore necessary that universities develop clear policies governing the use of these technologies.',
  'Many workers fear that their jobs will be replaced by automated systems, while others argue that new professions will emerge as a consequence of technological progress.',
  'Governments, universities, and private organizations must work together in order to ensure that technological progress serves the interests of the public.',
  'Unless appropriate measures are taken, the benefits of these innovations might not be equally distributed among all members of society.',
  'Others are responsible for the decision.',
  'The report examines how ethical considerations play a role.',
  'She did not need more time.',
  'They did not feed the animals.',
  'If students study regularly, they will succeed.',
  'The committee recommends that the university develop clear guidelines.',
  'The library allows borrowing up to five books.',
  'Visitors are not permitted to park here.',
  'Unless the weather improves, the event will be canceled.',
  'It is necessary that this process be transparent.',
  'It is necessary that every applicant submit a sample.',
];

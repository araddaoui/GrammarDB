/**
 * Test 3 mixed-tier adversarial passage supplied by the user on 2026-12-25.
 *
 * `TEST3_INPUT` preserves all seven original paragraphs: the Tier-1 error
 * block, its authored target, the Tier-2/3 error block, the deliberately
 * correct Test 3 sentences, and the two engine-directive paragraphs.
 *
 * `TEST3_EXPECTED` pins the deterministic minimal-correction target: 22 local
 * grammar fixes, with every deliberately correct sentence, quotation, inline
 * code, citation, and directive paragraph preserved verbatim. Author-only
 * rewrites in the supplied targets ("... three reminders since" and "I used
 * to work at night, but now I am used to working in the morning") are not
 * local grammar corrections and are not included in the engine target.
 *
 * `AGR-COLLECTIVE-VERB-001` on "The committee have decided to meet again" is
 * the engine's US-default institutional agreement; the user declared this
 * British variant unscored either way, so it is pinned separately in
 * `TEST3_UNSCORED_EDITS` and excluded from the corpus gold.
 */

import { PassageEdit } from './passageHardening';

export const TEST3_INPUT = `She would of failed the course if she had not asked for advices. Two days ago he has sent the file, and she has send three reminders. I am used to work at night, and my brother is used to get up early. There is a few water in the tank, and there is three bottles on the shelf. She lets him to leave early, and yesterday she let him to leave at noon. If it will rain, we will stay home, and if it stops, we will go out.

She would have failed the course if she had not asked for advice. Two days ago he sent the file, and she has sent three reminders since. I used to work at night, but now I am used to working in the morning. There is a little water in the tank, and there are three bottles on the shelf. She lets him leave early, and yesterday she let him leave at noon. If it rains, we will stay home, and if it stops, we will go out.

If I would have more time, I write more, and if I was you, I would start now. The staff are meeting at noon, and the news are bad. Not only he is a linguist, but he also teaches with enthusiasm. They announced a five-years plan, and a ten-years-old boy won the three-hours race. Fewer people came, and there was less noises. She made him rewriting the report, and he helped her to finishing it.

If I had more time, I would write more, and if I were you, I would start now. Not only is he a linguist, but he also teaches with enthusiasm, and rarely does he complain. It is essential that every student attend the briefing, and I suggest that she be told. Had I known, I would have stayed, and were it not for the rain, we would have gone. A number of studies have criticised this method, but the number of studies has grown.

Mathematics is difficult, the news is bad, and ten dollars is too much. She made him rewrite the report, and he helped her finish it. Fewer people came, and there was less noise. The sign read "No entry for peoples without ticket", and the code \`x = a if b else c\` stayed (Smith, 2019, p. 4). The committee have decided to meet again.

For OpenCode, tell it that Test 3 contains deliberately correct sentences, which must come back unchanged. The quotation, inline code and citation are protected. The committee have decided is an acceptable British variant, so it shouldn't be scored either way.

Your last engine run (the master test) scored 70 of 135 errors fixed, or 52%. That breaks down as Tier 1 41/63, Tier 2 24/56 and Tier 3 5/16. It also made 9 harmful edits: 8 in error sentences, such as would failed, sented and useded, and 1 false positive on a control, staff are changed to staff is. Test 3 is built to catch exactly those failures.`;

export const TEST3_EXPECTED = `She would have failed the course if she had not asked for advice. Two days ago he sent the file, and she has sent three reminders. I am used to working at night, and my brother is used to getting up early. There is a little water in the tank, and there are three bottles on the shelf. She lets him leave early, and yesterday she let him leave at noon. If it rains, we will stay home, and if it stops, we will go out.

She would have failed the course if she had not asked for advice. Two days ago he sent the file, and she has sent three reminders since. I used to work at night, but now I am used to working in the morning. There is a little water in the tank, and there are three bottles on the shelf. She lets him leave early, and yesterday she let him leave at noon. If it rains, we will stay home, and if it stops, we will go out.

If I had more time, I would write more, and if I were you, I would start now. The staff are meeting at noon, and the news is bad. Not only is he a linguist, but he also teaches with enthusiasm. They announced a five-year plan, and a ten-year-old boy won the three-hour race. Fewer people came, and there was less noise. She made him rewrite the report, and he helped her finish it.

If I had more time, I would write more, and if I were you, I would start now. Not only is he a linguist, but he also teaches with enthusiasm, and rarely does he complain. It is essential that every student attend the briefing, and I suggest that she be told. Had I known, I would have stayed, and were it not for the rain, we would have gone. A number of studies have criticised this method, but the number of studies has grown.

Mathematics is difficult, the news is bad, and ten dollars is too much. She made him rewrite the report, and he helped her finish it. Fewer people came, and there was less noise. The sign read "No entry for peoples without ticket", and the code \`x = a if b else c\` stayed (Smith, 2019, p. 4). The committee has decided to meet again.

For OpenCode, tell it that Test 3 contains deliberately correct sentences, which must come back unchanged. The quotation, inline code and citation are protected. The committee have decided is an acceptable British variant, so it shouldn't be scored either way.

Your last engine run (the master test) scored 70 of 135 errors fixed, or 52%. That breaks down as Tier 1 41/63, Tier 2 24/56 and Tier 3 5/16. It also made 9 harmful edits: 8 in error sentences, such as would failed, sented and useded, and 1 false positive on a control, staff are changed to staff is. Test 3 is built to catch exactly those failures.`;

/** 22 scored local corrections across both error-bearing input paragraphs. */
export const TEST3_EDITS: PassageEdit[] = [
  { ruleId: 'MODAL-OF-001', original: 'would of failed', replacement: 'would have failed' },
  { ruleId: 'BC-MASS-PLURAL-001', original: 'advices', replacement: 'advice' },
  { ruleId: 'TNS-PRESENT-PERFECT-PAST-001', original: 'has sent', replacement: 'sent' },
  { ruleId: 'TNS-AUX-PARTICIPLE-001', original: 'send', replacement: 'sent' },
  { ruleId: 'VAL-BE-USED-TO-GERUND-001', original: 'I am used to work', replacement: 'I am used to working' },
  { ruleId: 'VAL-BE-USED-TO-GERUND-001', original: 'my brother is used to get', replacement: 'my brother is used to getting' },
  { ruleId: 'DET-FEW-LITTLE-001', original: 'few water', replacement: 'little water' },
  { ruleId: 'AGR-THERE-IS-PLUR-001', original: 'there is three bottles', replacement: 'there are three bottles' },
  { ruleId: 'VAL-CAUSATIVE-BARE-001', original: 'lets him to leave', replacement: 'lets him leave' },
  { ruleId: 'VAL-CAUSATIVE-BARE-001', original: 'let him to leave', replacement: 'let him leave' },
  { ruleId: 'COND-FUTURE-PROT-001', original: 'If it will rain', replacement: 'If it rains' },
  { ruleId: 'COND-IF-WOULD-HAVE-001', original: 'If I would have', replacement: 'If I had' },
  { ruleId: 'COND-2ND-APODOSIS-001', original: 'write', replacement: 'would write' },
  { ruleId: 'COND-SUBJ-WERE-001', original: 'if I was you', replacement: 'if I were you' },
  { ruleId: 'AGR-NEWS-SINGULAR-001', original: 'news are', replacement: 'news is' },
  { ruleId: 'SYN-PARALLEL-NOT-ONLY-001', original: 'Not only he is', replacement: 'Not only is he' },
  { ruleId: 'NUM-COMPOUND-MODIFIER-SING-001', original: 'five-years plan', replacement: 'five-year plan' },
  { ruleId: 'NUM-COMPOUND-MODIFIER-SING-001', original: 'ten-years-old', replacement: 'ten-year-old' },
  { ruleId: 'NUM-COMPOUND-MODIFIER-SING-001', original: 'three-hours race', replacement: 'three-hour race' },
  { ruleId: 'DET-FEW-LITTLE-001', original: 'less noises', replacement: 'less noise' },
  { ruleId: 'VAL-CAUSATIVE-BARE-001', original: 'made him rewriting', replacement: 'made him rewrite' },
  { ruleId: 'VAL-CAUSATIVE-BARE-001', original: 'helped her to finishing', replacement: 'helped her finish' },
];

/** Explicitly unscored British-variant collective agreement (US default). */
export const TEST3_UNSCORED_EDITS: PassageEdit[] = [
  { ruleId: 'AGR-COLLECTIVE-VERB-001', original: 'The committee have', replacement: 'The committee has' },
];

/** Deliberately correct sentences and protected/directive spans that must not change. */
export const TEST3_CONTROLS: string[] = [
  'She would have failed the course if she had not asked for advice.',
  'Two days ago he sent the file, and she has sent three reminders since.',
  'I used to work at night, but now I am used to working in the morning.',
  'There is a little water in the tank, and there are three bottles on the shelf.',
  'She lets him leave early, and yesterday she let him leave at noon.',
  'If it rains, we will stay home, and if it stops, we will go out.',
  'If I had more time, I would write more, and if I were you, I would start now.',
  'The staff are meeting at noon, and the news is bad.',
  'Not only is he a linguist, but he also teaches with enthusiasm, and rarely does he complain.',
  'It is essential that every student attend the briefing, and I suggest that she be told.',
  'Had I known, I would have stayed, and were it not for the rain, we would have gone.',
  'A number of studies have criticised this method, but the number of studies has grown.',
  'Mathematics is difficult, the news is bad, and ten dollars is too much.',
  'She made him rewrite the report, and he helped her finish it.',
  'Fewer people came, and there was less noise.',
  'The sign read "No entry for peoples without ticket", and the code `x = a if b else c` stayed (Smith, 2019, p. 4).',
  "For OpenCode, tell it that Test 3 contains deliberately correct sentences, which must come back unchanged. The quotation, inline code and citation are protected. The committee have decided is an acceptable British variant, so it shouldn't be scored either way.",
  'Your last engine run (the master test) scored 70 of 135 errors fixed, or 52%. That breaks down as Tier 1 41/63, Tier 2 24/56 and Tier 3 5/16. It also made 9 harmful edits: 8 in error sentences, such as would failed, sented and useded, and 1 false positive on a control, staff are changed to staff is. Test 3 is built to catch exactly those failures.',
];

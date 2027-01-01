import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import { replayEditTrace } from '../../evaluation/ruleScorecard';

const DEFAULT: EngineConfig = { mode: 'autoApply', minAutoApplyConfidence: 0.95 };

function run(text: string, config: EngineConfig = DEFAULT) {
  return new IdiomOptimaEngine().process(text, config);
}

test('plural agreement rules preserve the selected verb instead of forcing "demonstrate" or "show"', () => {
  assert.equal(
    run('The findings indicates a shift.').outputText,
    'The findings indicate a shift.'
  );
  assert.equal(
    run('The results reveals a pattern.').outputText,
    'The results reveal a pattern.'
  );
  assert.equal(
    run('The results shows that the hypothesis was validated.').outputText,
    'The results show that the hypothesis was validated.'
  );
});

test('distributive "neither of the [plural]" takes a singular verb without oscillating', () => {
  assert.equal(
    run('Neither of the models was accurate.').outputText,
    'Neither of the models was accurate.'
  );
  assert.equal(
    run('Neither of the models were accurate.').outputText,
    'Neither of the models was accurate.'
  );
  assert.equal(
    run('Neither of the models is accurate.').outputText,
    'Neither of the models is accurate.'
  );
  assert.equal(
    run('Neither of the models are accurate.').outputText,
    'Neither of the models is accurate.'
  );
  // A plain plural subject still takes "were".
  assert.equal(run('The models was outdated.').outputText, 'The models were outdated.');
});

test('"a/no mention about" is a noun phrase and keeps its preposition', () => {
  assert.equal(
    run('He made a mention about the issue.').outputText,
    'He made a mention about the issue.'
  );
  assert.equal(
    run('There was no mention about the budget.').outputText,
    'There was no mention about the budget.'
  );
  assert.equal(
    run('He mentioned about the issue.').outputText,
    'He mentioned the issue.'
  );
});

test('embedded question inversion handles a subject followed by a participial predicate', () => {
  assert.equal(
    run('We explained why was the reaction delayed.').outputText,
    'We explained why the reaction was delayed.'
  );
  assert.equal(
    run('They wondered where the laboratory was.').outputText,
    'They wondered where the laboratory was.'
  );
});

test('"good in writing" keeps the gerund when selecting "at"', () => {
  // BC-PREP-GOOD-AT-001 is experimental, so the edit is a suggestion only.
  const result = run('He is good in writing.');
  const candidate = result.candidates.find((c) => c.ruleId === 'BC-PREP-GOOD-AT-001');
  assert.equal(candidate?.original, 'good in writing');
  assert.equal(candidate?.replacement, 'good at writing');
});

test('out-of-scope concision and style rules are suggested but never auto-applied', () => {
  const result = run('With regard to the budget, we agreed.');
  assert.equal(result.outputText, 'With regard to the budget, we agreed.');
  assert.ok(result.suggestedCandidates.some((c) => c.ruleId === 'CONCISE-REGARDING-001'));
  assert.equal(
    result.appliedCandidates.some((c) => c.category === 'CONCISE' || c.category === 'STYLE'),
    false
  );
});

test('replay keeps original coordinates for an edit that follows an earlier replacement', () => {
  const input = 'If they had acted last year, pollution level will drop today.';
  const result = run(input);
  assert.equal(
    result.outputText,
    'If they had acted last year, pollution levels would drop today.'
  );
  const replay = replayEditTrace(input, result.editTrace ?? []);
  const conditionalEdit = replay.edits.find((edit) => edit.ruleId === 'COND-MIXED-APODOSIS-001');
  assert.ok(conditionalEdit);
  assert.equal(
    input.slice(conditionalEdit.originalStart, conditionalEdit.originalEnd),
    'will drop'
  );
  assert.equal(conditionalEdit.replacement, 'would drop');
});

test('plural antecedent possessive is corrected end to end', () => {
  assert.equal(
    run('Athletes should consult his doctor before using performance-enhancing drugs.').outputText,
    'Athletes should consult their doctor before using performance-enhancing drugs.'
  );
  // Singular antecedent is untouched.
  assert.equal(
    run('An athlete should consult his doctor before using drugs.').outputText,
    'An athlete should consult his doctor before using drugs.'
  );
});

test('modal auxiliaries take the base verb', () => {
  assert.equal(run('She can sings very well.').outputText, 'She can sing very well.');
  assert.equal(
    run('The supervisor said that she will follows up with the team.').outputText,
    'The supervisor said that she will follow up with the team.'
  );
  assert.equal(
    run('They suggest that teachers should receiving better training.').outputText,
    'They suggest that teachers should receive better training.'
  );
  // A progressive after "be" is grammatical and stays untouched.
  assert.equal(
    run('They suggest that teachers should be receiving better training.').outputText,
    'They suggest that teachers should be receiving better training.'
  );
  // Questions keep the noun subject after the auxiliary.
  assert.equal(run('Can results be trusted?').outputText, 'Can results be trusted?');
});

test('grammar coverage expansion families correct piloted holdout issues', () => {
  const cases: Array<[string, string]> = [
    ['He is more taller than me.', 'He is taller than me.'],
    ['I am agree with the plan.', 'I agree with the plan.'],
    ['The reports that the auditor submitted was incomplete.', 'The reports that the auditor submitted were incomplete.'],
    ['By the time we arrived, the meeting already started.', 'By the time we arrived, the meeting had already started.'],
    ['She has finished the report yesterday.', 'She finished the report yesterday.'],
    ['He is honest man respected by his colleagues.', 'He is an honest man respected by his colleagues.'],
    ['The sun rises in east every morning.', 'The sun rises in the east every morning.'],
    ['The committee made a unanimous decide to postpone the launch.', 'The committee made a unanimous decision to postpone the launch.'],
    ['Her explanation was very clear and logic.', 'Her explanation was very clear and logical.'],
    ['The new employees introduced himself to the team.', 'The new employees introduced themselves to the team.'],
    ['The book which cover is torn belongs to the library.', 'The book whose cover is torn belongs to the library.'],
    ['The man who I met him yesterday is my uncle.', 'The man who I met yesterday is my uncle.'],
    ['Last week, the team conduct a survey of local businesses.', 'Last week, the team conducted a survey of local businesses.'],
    ['After they corrected the labels, the results become much more reliable and the model performed better.', 'After they corrected the labels, the results became much more reliable and the model performed better.'],
    ['However, each team member need to document their changes before the paper is submit.', 'However, each team member needs to document their changes before the paper is submitted.'],
    ['The analyst explained that she has forgotten to attach the file.', 'The analyst explained that she had forgotten to attach the file.'],
    ['The appendixes needed to be revise.', 'The appendixes needed to be revised.'],
    ['The workshop was designed for students whom want to improve there writing skills.', 'The workshop was designed for students who want to improve their writing skills.'],
    ['Participants should bring there own laptops and must to register in advance.', 'Participants should bring their own laptops and must register in advance.'],
    ['Although it was raining, we decided to go for a walk', 'Although it was raining, we decided to go for a walk.'],
    ['The company hired three new staff: a designer a developer, and a project manager.', 'The company hired three new staff: a designer, a developer, and a project manager.'],
    ['The team achived its target ahead of schedule.', 'The team achieved its target ahead of schedule.'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(run(input).outputText, expected, input);
  }
  // Fixed-point and negative controls stay unchanged.
  const negatives = [
    'Each team member needs to document the changes.',
    'The paper is submitted.',
    'The key is focus.',
    'The only constant is change.',
    'The issue is use of force.',
    'The book whose cover is torn belongs to the library.',
    'The man who I met yesterday is my uncle.',
    'She can sing very well.',
    'We went there yesterday.',
    'The sun rises in the east every morning.',
  ];
  for (const input of negatives) {
    assert.equal(run(input).outputText, input, input);
  }
});

test('administrative meeting residual errors are corrected without overcorrection', () => {
  const cases: Array<[string, string]> = [
    [
      'Employees are now expected to communicate with colleagues who work in different countries and comes from different cultural backgrounds.',
      'Employees are now expected to communicate with colleagues who work in different countries and come from different cultural backgrounds.',
    ],
    [
      'It is difficult for participants to understands the intentions of their colleagues.',
      'It is difficult for participants to understand the intentions of their colleagues.',
    ],
    [
      'Last Monday, our department organize a meeting.',
      'Last Monday, our department organized a meeting.',
    ],
    [
      'The manager asked everyone to expressing their opinions freely.',
      'The manager asked everyone to express their opinions freely.',
    ],
    [
      'If the management would communicate more clearly, employees would benefit.',
      'If the management communicated more clearly, employees would benefit.',
    ],
    [
      'The instructions are easy to follows.',
      'The instructions are easy to follow.',
    ],
    [
      'By the end of the meeting, we had reached to several agreements.',
      'By the end of the meeting, we had reached several agreements.',
    ],
    [
      'There remains many questions that need to be addressed.',
      'There remain many questions that need to be addressed.',
    ],
  ];
  for (const [input, expected] of cases) {
    assert.equal(run(input).outputText, expected, input);
  }
  const negatives = [
    'Participants are encouraged to ask questions.',
    'The studies collect data and reports.',
    'There remains little evidence for the claim.',
    'The teacher gave the books to students.',
  ];
  for (const input of negatives) {
    assert.equal(run(input).outputText, input, input);
  }
});

test('AI society residual errors are corrected without overcorrection', () => {
  const cases: Array<[string, string]> = [
    [
      'Others believes that excessive dependence on automated systems may reduce independent thinking.',
      'Others believe that excessive dependence on automated systems may reduce independent thinking.',
    ],
    [
      'These technologies should be allowed replacing human judgment.',
      'These technologies should be allowed to replace human judgment.',
    ],
    [
      'The system is used in situations where ethical considerations plays a central role.',
      'The system is used in situations where ethical considerations play a central role.',
    ],
    [
      'However, the researchers did not examined whether the students improved.',
      'However, the researchers did not examine whether the students improved.',
    ],
    [
      'If educational institutions will introduce AI systems, they may expose students to ethical problems.',
      'If educational institutions introduce AI systems, they may expose students to ethical problems.',
    ],
    [
      'It is therefore necessary that universities develops clear policies.',
      'It is therefore necessary that universities develop clear policies.',
    ],
    [
      'Many workers fear automation, while others argues that new professions will emerge.',
      'Many workers fear automation, while others argue that new professions will emerge.',
    ],
    [
      'Governments must work together in order to ensuring that progress serves the public.',
      'Governments must work together in order to ensure that progress serves the public.',
    ],
    [
      'Unless appropriate measures will be taken, the benefits might not be equally distributed.',
      'Unless appropriate measures are taken, the benefits might not be equally distributed.',
    ],
  ];
  for (const [input, expected] of cases) {
    assert.equal(run(input).outputText, expected, input);
  }
  const negatives = [
    'The library allows borrowing up to five books.',
    'The committee recommends that the university develop clear guidelines.',
    'They did not need more time.',
    'They did not feed the animals.',
    'If students study regularly, they will succeed.',
    'Unless appropriate measures are taken, the benefits might not be equally distributed.',
  ];
  for (const input of negatives) {
    assert.equal(run(input).outputText, input, input);
  }
});

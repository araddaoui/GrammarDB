import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';

const engine = new IdiomOptimaEngine();
const auto = (text: string): string =>
  engine.process(text, { mode: 'autoApply', minAutoApplyConfidence: 0.98 } as EngineConfig).outputText;

// Regression coverage for the out-of-distribution stress passage: every case
// below was either a new error introduced by the engine or a clear miss.

test('quotation marks are protected for every rule source', () => {
  assert.equal(
    auto('The author wrote, "The results is always bad."'),
    'The author wrote, "The results is always bad."'
  );
  assert.equal(
    auto('He admitted, "I have went through the same problem."'),
    'He admitted, "I have went through the same problem."'
  );
});

test('subject selection stops at clause boundaries', () => {
  assert.equal(
    auto('There are many reasons, but the biggest one is that writers depend on tools.'),
    'There are many reasons, but the biggest one is that writers depend on tools.'
  );
  assert.equal(
    auto('The samples were collected, and its author is married to a colleague.'),
    'The samples were collected, and its author is married to a colleague.'
  );
});

test('a complementizer that keeps its embedded subject', () => {
  assert.equal(
    auto('Many participants reported that they was confused.'),
    'Many participants reported that they were confused.'
  );
});

test('expletive there agrees with the real complement', () => {
  assert.equal(
    auto('There is few information about the cause.'),
    'There is little information about the cause.'
  );
});

test('phrase rewrites preserve mid-sentence case', () => {
  assert.equal(
    auto('The situation if they will continue is serious.'),
    'The situation if they continue is serious.'
  );
});

test('mass nouns reject the indefinite article', () => {
  assert.equal(auto('The lab will provide a equipment.'), 'The lab will provide equipment.');
  assert.equal(auto('The team works with a software.'), 'The team works with software.');
});

test('capable of selects a gerund', () => {
  assert.equal(
    auto('She is capable of handle large samples.'),
    'She is capable of handling large samples.'
  );
});

test('institutional collectives agree as a unit', () => {
  assert.equal(
    auto('The committee have reached their decision.'),
    'The committee has reached its decision.'
  );
});

test('the infinitive takes the base form', () => {
  assert.equal(auto('She asked to wrote the summary.'), 'She asked to write the summary.');
});

test('comma splices are rewritten even in longer sentences', () => {
  assert.equal(
    auto('A researcher must develop strategies, they cannot ever rely on instinct, and please revise.'),
    'A researcher must develop strategies; they cannot ever rely on instinct, and please revise.'
  );
});

test('manner verbs take adverbs', () => {
  assert.equal(
    auto('Please revise more careful before submission.'),
    'Please revise more carefully before submission.'
  );
});

test('double negatives are reduced once', () => {
  assert.equal(auto('They could not hardly finish the work.'), 'They could hardly finish the work.');
  assert.equal(auto('He does not have no idea.'), 'He does not have any idea.');
});

test('coordinated subjects take subject pronouns', () => {
  assert.equal(
    auto('Me and my colleague submitted the report.'),
    'My colleague and I submitted the report.'
  );
});

test('double comparatives drop the extra degree word', () => {
  assert.equal(auto('This option is less cheaper than the other.'), 'This option is cheaper than the other.');
});

test('nonrestrictive that becomes which', () => {
  assert.equal(
    auto('The manuscript, that was written in 2020, was accepted.'),
    'The manuscript, which was written in 2020, was accepted.'
  );
});

test('fixed phrases and confusables', () => {
  assert.equal(auto('The decision was made in a haste.'), 'The decision was made in haste.');
  assert.equal(
    auto('The design follows the principal of least effort.'),
    'The design follows the principle of least effort.'
  );
  assert.equal(
    auto("The students forgot they're equipment at home."),
    'The students forgot their equipment at home.'
  );
  assert.equal(auto('The screw was lose after the repair.'), 'The screw was loose after the repair.');
});

test('distributive each is singular', () => {
  assert.equal(
    auto('Each of them have their own reasons.'),
    'Each of them has its own reasons.'
  );
  assert.equal(
    auto('The manuscript comprises five separate sections, each of them have its own problems.'),
    'The manuscript comprises five separate sections, each of them has its own problems.'
  );
  assert.equal(
    auto('Each of the participants have completed the survey.'),
    'Each of the participants has completed the survey.'
  );
});

test('plural partitives are left untouched', () => {
  assert.equal(
    auto('All of the participants have completed the survey.'),
    'All of the participants have completed the survey.'
  );
  assert.equal(
    auto('A number of participants have completed the survey.'),
    'A number of participants have completed the survey.'
  );
});

test('a modal does not stack with able to', () => {
  assert.equal(auto('They can able to finish the task.'), 'They can finish the task.');
});

test('neither nor agrees with the nearer subject', () => {
  assert.equal(
    auto('Neither the students nor the supervisor were ready.'),
    'Neither the students nor the supervisor was ready.'
  );
});

test('countable plurals take number, not amount', () => {
  assert.equal(
    auto('The amount of mistakes was surprising.'),
    'The number of mistakes was surprising.'
  );
});

test('an inferred dangling agent is rewritten deterministically', () => {
  const source =
    'She entered the reading room. Walking through the archive, the files were difficult to locate.';
  const result = engine.process(source, {
    mode: 'autoApply',
    minAutoApplyConfidence: 0.95,
  } as EngineConfig);
  assert.equal(
    result.outputText,
    'She entered the reading room. As she walked through the archive, the files were difficult to locate.'
  );
  assert.ok(
    result.appliedCandidates.some(
      (candidate) =>
        candidate.ruleId === 'SYN-DANG-PRES-PART-001' &&
        candidate.replacement === 'As she walked through the archive'
    ),
    'the inferred rewrite is applied deterministically'
  );
});

test('a human collective is never forced into plural agreement', () => {
  assert.equal(
    auto('The team works with a software for analysis.'),
    'The team works with software for analysis.'
  );
});

test('mandative governors take the subjunctive base verb', () => {
  assert.equal(
    auto('The board suggested that he submits the report early.'),
    'The board suggested that he submit the report early.'
  );
  assert.equal(
    auto('It is essential that every applicant submits a sample.'),
    'It is essential that every applicant submit a sample.'
  );
  assert.equal(
    auto('It is therefore essential that educational institutions adopts approaches which encourages critical thinking.'),
    'It is therefore essential that educational institutions adopt approaches which encourage critical thinking.'
  );
  // A past-tense adjective frame in reported speech accepts the backshifted
  // indicative; forcing the subjunctive there is an overcorrection.
  assert.equal(
    auto('He reminded us that it was important that every participant submits their report.'),
    'He reminded us that it was important that every participant submits their report.'
  );
  // A factive "suggests that" clause is not mandative.
  assert.equal(
    auto('The study suggests that exercise reduces cognitive decline.'),
    'The study suggests that exercise reduces cognitive decline.'
  );
});

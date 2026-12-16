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

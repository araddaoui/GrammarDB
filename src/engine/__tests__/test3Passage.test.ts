import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  TEST3_CONTROLS,
  TEST3_EDITS,
  TEST3_EXPECTED,
  TEST3_INPUT,
  TEST3_UNSCORED_EDITS,
} from './fixtures/test3Passage';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('test 3: input produces the exact minimal target with all seven paragraph breaks', () => {
  const result = run(TEST3_INPUT);
  assert.equal(result.outputText, TEST3_EXPECTED);
  assert.equal(TEST3_INPUT.split('\n\n').length, 7);
  assert.equal(TEST3_EXPECTED.split('\n\n').length, 7);
  assert.equal(result.appliedCandidates.length, 23);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('test 3: every applied edit is attributed to its intended rule', () => {
  const result = run(TEST3_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = [...TEST3_EDITS, ...TEST3_UNSCORED_EDITS].map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(TEST3_EDITS.length, 22);
});

test('test 3: reviewed target is a fixed point with zero applied or suggested edits', () => {
  const result = run(TEST3_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, TEST3_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('test 3: deliberately correct sentences, protected spans and directives stay unchanged', () => {
  for (const sentence of TEST3_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `control received applied edits: ${sentence} (${result.appliedCandidates.map((c) => c.ruleId).join(', ')})`
    );
  }
});

test('test 3: repeated runs are deterministic', () => {
  const first = run(TEST3_INPUT);
  const second = run(TEST3_INPUT);
  assert.equal(second.outputText, first.outputText);
  const sequence = (result: typeof first) =>
    result.appliedCandidates.map((candidate) => `${candidate.ruleId}:${candidate.original}->${candidate.replacement}`);
  assert.deepEqual(sequence(second), sequence(first));
});

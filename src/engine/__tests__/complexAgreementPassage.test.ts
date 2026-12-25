import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  COMPLEX_AGREEMENT_CONTROLS,
  COMPLEX_AGREEMENT_EDITS,
  COMPLEX_AGREEMENT_EXPECTED,
  COMPLEX_AGREEMENT_INPUT,
} from './fixtures/complexAgreementPassage';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('complex agreement: input produces the exact reviewed target with paragraph breaks', () => {
  const result = run(COMPLEX_AGREEMENT_INPUT);
  assert.equal(result.outputText, COMPLEX_AGREEMENT_EXPECTED);
  assert.equal(
    COMPLEX_AGREEMENT_INPUT.split('\n\n').length,
    COMPLEX_AGREEMENT_EXPECTED.split('\n\n').length
  );
  assert.equal(result.appliedCandidates.length, 52);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('complex agreement: every applied edit is attributed to its intended rule', () => {
  const result = run(COMPLEX_AGREEMENT_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = COMPLEX_AGREEMENT_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(COMPLEX_AGREEMENT_EDITS.length, 52);
});

test('complex agreement: reviewed target is a fixed point with zero applied or suggested edits', () => {
  const result = run(COMPLEX_AGREEMENT_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, COMPLEX_AGREEMENT_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('complex agreement: corrected sentences and clean lookalikes receive zero applied edits', () => {
  for (const sentence of COMPLEX_AGREEMENT_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(result.appliedCandidates.length, 0, `control received applied edits: ${sentence} (${result.appliedCandidates.map((c) => c.ruleId).join(', ')})`);
  }
});

test('complex agreement: repeated runs are deterministic', () => {
  const first = run(COMPLEX_AGREEMENT_INPUT);
  const second = run(COMPLEX_AGREEMENT_INPUT);
  assert.equal(second.outputText, first.outputText);
  const sequence = (result: typeof first) =>
    result.appliedCandidates.map((candidate) => `${candidate.ruleId}:${candidate.original}->${candidate.replacement}`);
  assert.deepEqual(sequence(second), sequence(first));
});

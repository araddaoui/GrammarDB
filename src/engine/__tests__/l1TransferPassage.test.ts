import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  L1_TRANSFER_CONTROLS,
  L1_TRANSFER_EDITS,
  L1_TRANSFER_EXPECTED,
  L1_TRANSFER_INPUT,
} from './fixtures/l1TransferPassage';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('L1 transfer: input produces the exact reviewed target with paragraph breaks', () => {
  const result = run(L1_TRANSFER_INPUT);
  assert.equal(result.outputText, L1_TRANSFER_EXPECTED);
  assert.equal(
    L1_TRANSFER_INPUT.split('\n\n').length,
    L1_TRANSFER_EXPECTED.split('\n\n').length
  );
  assert.equal(result.appliedCandidates.length, 71);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('L1 transfer: every applied edit is attributed to its intended rule', () => {
  const result = run(L1_TRANSFER_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = L1_TRANSFER_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(L1_TRANSFER_EDITS.length, 71);
});

test('L1 transfer: reviewed target is a fixed point with zero applied or suggested edits', () => {
  const result = run(L1_TRANSFER_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, L1_TRANSFER_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('L1 transfer: corrected sentences and clean lookalikes receive zero applied edits', () => {
  for (const sentence of L1_TRANSFER_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(result.appliedCandidates.length, 0, `control received applied edits: ${sentence} (${result.appliedCandidates.map((c) => c.ruleId).join(', ')})`);
  }
});

test('L1 transfer: repeated runs are deterministic', () => {
  const first = run(L1_TRANSFER_INPUT);
  const second = run(L1_TRANSFER_INPUT);
  assert.equal(second.outputText, first.outputText);
  const sequence = (result: typeof first) =>
    result.appliedCandidates.map((candidate) => `${candidate.ruleId}:${candidate.original}->${candidate.replacement}`);
  assert.deepEqual(sequence(second), sequence(first));
});

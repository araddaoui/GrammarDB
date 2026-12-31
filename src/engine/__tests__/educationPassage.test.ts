import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  EDUCATION_CONTROLS,
  EDUCATION_EDITS,
  EDUCATION_EXPECTED,
  EDUCATION_INPUT,
} from './fixtures/educationPassage';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('education passage: input produces the adjudicated target with all four residual errors fixed', () => {
  const result = run(EDUCATION_INPUT);
  assert.equal(result.outputText, EDUCATION_EXPECTED);
  assert.equal(result.appliedCandidates.length, 27);
});

test('education passage: every applied edit is attributed to its intended rule', () => {
  const result = run(EDUCATION_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = EDUCATION_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(EDUCATION_EDITS.length, 27);
});

test('education passage: corrected target is a fixed point with zero applied edits', () => {
  const result = run(EDUCATION_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, EDUCATION_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('education passage: corrected sentences and lookalikes stay unchanged', () => {
  for (const sentence of EDUCATION_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(result.appliedCandidates.length, 0, `control received applied edits: ${sentence}`);
  }
});

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  AI_SOCIETY_CONTROLS,
  AI_SOCIETY_EDITS,
  AI_SOCIETY_EXPECTED,
  AI_SOCIETY_INPUT,
} from './fixtures/aiSociety';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('AI society: input produces the adjudicated target with all residual errors fixed', () => {
  const result = run(AI_SOCIETY_INPUT);
  assert.equal(result.outputText, AI_SOCIETY_EXPECTED);
  assert.equal(
    AI_SOCIETY_INPUT.split('\n\n').length,
    AI_SOCIETY_EXPECTED.split('\n\n').length
  );
  assert.equal(result.appliedCandidates.length, AI_SOCIETY_EDITS.length);
});

test('AI society: every applied edit is attributed to its intended rule', () => {
  const result = run(AI_SOCIETY_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = AI_SOCIETY_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(AI_SOCIETY_EDITS.length, 24);
});

test('AI society: corrected target is a fixed point with zero applied edits', () => {
  const result = run(AI_SOCIETY_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, AI_SOCIETY_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('AI society: corrected sentences and lookalikes stay unchanged', () => {
  for (const sentence of AI_SOCIETY_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `control received applied edits: ${sentence}`
    );
  }
});

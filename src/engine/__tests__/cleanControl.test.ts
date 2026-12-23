import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  CLEAN_CONTROL_CONTROLS,
  CLEAN_CONTROL_EXPECTED,
  CLEAN_CONTROL_INPUT,
} from './fixtures/cleanControl';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

test('clean control passage: zero applied, suggested, or suppressed edits', () => {
  const result = run(CLEAN_CONTROL_INPUT);
  assert.equal(result.outputText, CLEAN_CONTROL_INPUT);
  assert.equal(result.hasChanged, false);
  assert.equal(result.appliedCandidates.length, 0);
  assert.equal(result.suggestedCandidates.length, 0);
  assert.equal(result.suppressedCandidates.length, 0);
  assert.equal(result.passesExecuted, 1);
});

test('clean control passage: subordinate past-time clause does not rewrite the main-clause perfect', () => {
  const sentence =
    'Neither of the senior engineers has completed their diagnostic report, even though the deadline passed two days ago.';
  const result = run(sentence);
  assert.equal(result.outputText, sentence);
  assert.equal(result.appliedCandidates.length, 0);
});

test('clean control passage: local plural head owns "none of the archived records were"', () => {
  const sentence =
    'Although the manager looked tired, she spoke clearly and calmly, reassuring the staff that none of the archived records were lost.';
  const result = run(sentence);
  assert.equal(result.outputText, sentence);
  assert.equal(result.appliedCandidates.length, 0);
  assert.equal(
    result.suppressedCandidates.some((c) => c.ruleId === 'AGR-REL-INTERVENING-001'),
    false
  );
});

test('clean control passage: paragraph breaks, controls, and repeated runs are stable', () => {
  assert.equal(CLEAN_CONTROL_INPUT, CLEAN_CONTROL_EXPECTED);
  assert.equal(CLEAN_CONTROL_INPUT.split('\n\n').length, 3);
  for (const sentence of CLEAN_CONTROL_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence);
    assert.equal(result.appliedCandidates.length, 0);
  }
  assert.equal(run(CLEAN_CONTROL_INPUT).outputText, run(CLEAN_CONTROL_INPUT).outputText);
});

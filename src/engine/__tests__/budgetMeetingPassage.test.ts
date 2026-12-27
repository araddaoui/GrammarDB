import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  BUDGET_MEETING_CONTROLS,
  BUDGET_MEETING_EDITS,
  BUDGET_MEETING_EXPECTED,
  BUDGET_MEETING_INPUT,
} from './fixtures/budgetMeetingPassage';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('budget meeting: input produces the exact adjudicated target with paragraph breaks', () => {
  const result = run(BUDGET_MEETING_INPUT);
  assert.equal(result.outputText, BUDGET_MEETING_EXPECTED);
  assert.equal(BUDGET_MEETING_INPUT.split('\n').length, BUDGET_MEETING_EXPECTED.split('\n').length);
  assert.equal(result.appliedCandidates.length, 19);
  assert.equal(result.suggestedCandidates.length, 1);
});

test('budget meeting: every applied edit is attributed to its intended rule', () => {
  const result = run(BUDGET_MEETING_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = BUDGET_MEETING_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(BUDGET_MEETING_EDITS.length, 19);
});

test('budget meeting: adjudicated target is a fixed point with zero applied edits', () => {
  const result = run(BUDGET_MEETING_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, BUDGET_MEETING_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('budget meeting: dangling participle stays advisory and never auto-applies', () => {
  const result = run(BUDGET_MEETING_INPUT);
  const advisory = result.suggestedCandidates.find(
    (candidate) => candidate.ruleId === 'SYN-DANG-PERF-INTR-001'
  );
  assert.ok(advisory, 'dangling modifier advisory missing');
  assert.equal(
    result.appliedCandidates.some((candidate) => candidate.ruleId === 'SYN-DANG-PERF-INTR-001'),
    false
  );
});

test('budget meeting: corrected sentences and clean lookalikes receive zero applied edits', () => {
  for (const sentence of BUDGET_MEETING_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `control received applied edits: ${sentence} (${result.appliedCandidates.map((c) => c.ruleId).join(', ')})`
    );
  }
});

test('budget meeting: repeated runs are deterministic', () => {
  const first = run(BUDGET_MEETING_INPUT);
  const second = run(BUDGET_MEETING_INPUT);
  assert.equal(second.outputText, first.outputText);
  const sequence = (result: typeof first) =>
    result.appliedCandidates.map((candidate) => `${candidate.ruleId}:${candidate.original}->${candidate.replacement}`);
  assert.deepEqual(sequence(second), sequence(first));
});

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  ADMINISTRATIVE_MEETING_CONTROLS,
  ADMINISTRATIVE_MEETING_EDITS,
  ADMINISTRATIVE_MEETING_EXPECTED,
  ADMINISTRATIVE_MEETING_INPUT,
} from './fixtures/administrativeMeeting';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('administrative meeting: input produces the adjudicated target with all residual errors fixed', () => {
  const result = run(ADMINISTRATIVE_MEETING_INPUT);
  assert.equal(result.outputText, ADMINISTRATIVE_MEETING_EXPECTED);
  assert.equal(
    ADMINISTRATIVE_MEETING_INPUT.split('\n\n').length,
    ADMINISTRATIVE_MEETING_EXPECTED.split('\n\n').length
  );
  assert.equal(result.appliedCandidates.length, ADMINISTRATIVE_MEETING_EDITS.length);
});

test('administrative meeting: every applied edit is attributed to its intended rule', () => {
  const result = run(ADMINISTRATIVE_MEETING_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = ADMINISTRATIVE_MEETING_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(ADMINISTRATIVE_MEETING_EDITS.length, 22);
});

test('administrative meeting: corrected target is a fixed point with zero applied edits', () => {
  const result = run(ADMINISTRATIVE_MEETING_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, ADMINISTRATIVE_MEETING_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('administrative meeting: corrected sentences and lookalikes stay unchanged', () => {
  for (const sentence of ADMINISTRATIVE_MEETING_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `control received applied edits: ${sentence}`
    );
  }
});

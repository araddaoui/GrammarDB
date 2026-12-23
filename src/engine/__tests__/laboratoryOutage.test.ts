import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  LABORATORY_OUTAGE_CONTROLS,
  LABORATORY_OUTAGE_EDITS,
  LABORATORY_OUTAGE_EXPECTED,
  LABORATORY_OUTAGE_INPUT,
} from './fixtures/laboratoryOutage';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('laboratory outage: input produces the exact reviewed target with paragraph breaks', () => {
  const result = run(LABORATORY_OUTAGE_INPUT);
  assert.equal(result.outputText, LABORATORY_OUTAGE_EXPECTED);
  assert.equal(
    LABORATORY_OUTAGE_INPUT.split('\n\n').length,
    LABORATORY_OUTAGE_EXPECTED.split('\n\n').length
  );
  assert.equal(result.appliedCandidates.length, 24);
  assert.equal(result.suggestedCandidates.length, 0);
  assert.equal(result.passesExecuted, 2);
});

test('laboratory outage: every applied edit is attributed to its intended rule', () => {
  const result = run(LABORATORY_OUTAGE_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = LABORATORY_OUTAGE_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(LABORATORY_OUTAGE_EDITS.length, 24);
});

test('laboratory outage: inanimate noun phrases are never used as inferred dangling agents', () => {
  const result = run(LABORATORY_OUTAGE_INPUT);
  const dangling = result.appliedCandidates.find((c) => c.ruleId === 'SYN-DANG-PRES-PART-001');
  assert.ok(dangling);
  assert.equal(dangling.replacement, 'As the team walked into the conference room');
  assert.equal(result.stylisticAdvisories?.length ?? 0, 0);
});

test('laboratory outage: corrected target is a fixed point with zero applied or suggested edits', () => {
  const result = run(LABORATORY_OUTAGE_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, LABORATORY_OUTAGE_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
  assert.equal(result.suggestedCandidates.length, 0);
});

test('laboratory outage: clean lookalikes stay unchanged and repeated runs are deterministic', () => {
  for (const sentence of LABORATORY_OUTAGE_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(result.appliedCandidates.length, 0, `control received applied edits: ${sentence}`);
  }
  const first = run(LABORATORY_OUTAGE_INPUT);
  const second = run(LABORATORY_OUTAGE_INPUT);
  assert.equal(second.outputText, first.outputText);
  assert.deepEqual(
    second.appliedCandidates.map((c) => `${c.ruleId}:${c.original}->${c.replacement}`),
    first.appliedCandidates.map((c) => `${c.ruleId}:${c.original}->${c.replacement}`)
  );
});

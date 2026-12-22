import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { segmentSentences } from '../segmenter';
import { EngineConfig } from '../types';
import {
  PASSAGE55_CONTROLS,
  PASSAGE55_EDITS,
  PASSAGE55_EXPECTED,
  PASSAGE55_INPUT,
} from './fixtures/passage55';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('passage 55: input produces the corrected target exactly, including paragraph breaks', () => {
  const result = run(PASSAGE55_INPUT);
  assert.equal(result.outputText, PASSAGE55_EXPECTED);
  assert.equal(
    PASSAGE55_INPUT.split('\n\n').length,
    PASSAGE55_EXPECTED.split('\n\n').length
  );
  assert.equal(result.suggestedCandidates.length, 0);
});

test('passage 55: corrected target is a fixed point with zero applied edits', () => {
  const result = run(PASSAGE55_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, PASSAGE55_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('passage 55: every applied edit is attributed to its intended rule', () => {
  const result = run(PASSAGE55_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = PASSAGE55_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(result.appliedCandidates.length, 55);
  assert.equal(PASSAGE55_EDITS.length, 55);
});

test('passage 55: every corrected sentence is valid in isolation', () => {
  const sentences = segmentSentences(PASSAGE55_EXPECTED).map((sentence) => sentence.text.trim());
  assert.ok(sentences.length >= 30, `expected many sentences, got ${sentences.length}`);
  for (const sentence of sentences) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `isolated sentence changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `isolated sentence received applied edits: ${sentence} (${result.appliedCandidates
        .map((candidate) => candidate.ruleId)
        .join(', ')})`
    );
  }
});

test('passage 55: repeated runs are deterministic', () => {
  const first = run(PASSAGE55_INPUT);
  const second = run(PASSAGE55_INPUT);
  assert.equal(second.outputText, first.outputText);
  const sequence = (result: typeof first) =>
    result.appliedCandidates.map(
      (candidate) => `${candidate.ruleId}:${candidate.original}->${candidate.replacement}`
    );
  assert.deepEqual(sequence(second), sequence(first));
});

test('passage 55: corrected sentences and clean lookalike controls stay unchanged', () => {
  for (const sentence of PASSAGE55_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `control received applied edits: ${sentence} (${result.appliedCandidates
        .map((candidate) => candidate.ruleId)
        .join(', ')})`
    );
  }
});

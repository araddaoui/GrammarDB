import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { segmentSentences } from '../segmenter';
import { EngineConfig } from '../types';
import {
  PASSAGE_CONTROLS,
  PASSAGE_EDITS,
  PASSAGE_EXPECTED,
  PASSAGE_INPUT,
  PASSAGE_P0_CONTROLS,
} from './fixtures/passageHardening';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('passage hardening: input produces the corrected target exactly', () => {
  const result = run(PASSAGE_INPUT);
  assert.equal(result.outputText, PASSAGE_EXPECTED);
});

test('passage hardening: corrected target is a fixed point with zero applied edits', () => {
  const result = run(PASSAGE_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, PASSAGE_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('passage hardening: every expected sentence is valid in isolation', () => {
  const sentences = segmentSentences(PASSAGE_EXPECTED).map((sentence) => sentence.text.trim());
  assert.ok(sentences.length > 20, `expected many sentences, got ${sentences.length}`);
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

test('passage hardening: every applied edit is attributed to its intended rule', () => {
  const result = run(PASSAGE_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = PASSAGE_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(result.appliedCandidates.length, PASSAGE_EDITS.length);
});

test('passage hardening: repeated runs are deterministic', () => {
  const first = run(PASSAGE_INPUT);
  const second = run(PASSAGE_INPUT);
  assert.equal(second.outputText, first.outputText);
  const sequence = (result: typeof first) =>
    result.appliedCandidates.map((candidate) => `${candidate.ruleId}:${candidate.original}->${candidate.replacement}`);
  assert.deepEqual(sequence(second), sequence(first));
});

test('passage hardening: P0 lookalike controls receive zero applied edits', () => {
  for (const sentence of PASSAGE_P0_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `P0 control changed: ${sentence}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `P0 control received applied edits: ${sentence} (${result.appliedCandidates
        .map((candidate) => candidate.ruleId)
        .join(', ')})`
    );
  }
});

test('passage hardening: corrected sentences and P0 controls stay unchanged', () => {
  for (const sentence of PASSAGE_CONTROLS) {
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

test('passage hardening: protected spans remain byte-identical', () => {
  const quoted = '"These results does not supports the theory."';
  const url = 'https://example.org/paper';
  const code = '`p < 0.05`';
  const footnote = '[^1]';
  const citation = '[12]';
  const unicode = 'The team\u2019s analysis\u2014though preliminary\u2014was sound.';

  const untouched = [
    `The author wrote, ${quoted}`,
    `See ${url} for details.`,
    `Run ${code} before reporting.`,
    `The finding${footnote} was replicated.`,
    `The model, described in ${citation}, is robust.`,
    unicode,
  ];
  for (const input of untouched) {
    const result = run(input);
    assert.equal(result.outputText, input, `protected input changed: ${JSON.stringify(input)}`);
    const protectedTokens = [quoted, url, code, footnote, citation, unicode];
    for (const token of protectedTokens) {
      if (input.includes(token)) {
        assert.equal(
          result.outputText.includes(token),
          true,
          `protected span altered: ${JSON.stringify(token)} in ${JSON.stringify(result.outputText)}`
        );
      }
    }
  }

  const mixedUrl = `Yesterday, the team conduct the study; see ${url}.`;
  const fixedUrl = run(mixedUrl);
  assert.equal(fixedUrl.outputText.includes(url), true);
  assert.equal(fixedUrl.outputText.includes('conducted'), true);

  const mixedFootnote = `Yesterday, the team conduct the study${footnote}.`;
  const fixedFootnote = run(mixedFootnote);
  assert.equal(fixedFootnote.outputText.includes(footnote), true);
  assert.equal(fixedFootnote.outputText.includes('conducted'), true);
});

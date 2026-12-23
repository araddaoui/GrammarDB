import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  COMMITTEE_BUDGET_CONTROLS,
  COMMITTEE_BUDGET_EDITS,
  COMMITTEE_BUDGET_EXPECTED,
  COMMITTEE_BUDGET_INPUT,
} from './fixtures/committeeBudget';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const run = (text: string) => engine.process(text, autoConfig);

const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

test('committee budget: input produces the exact reviewed target with paragraph breaks', () => {
  const result = run(COMMITTEE_BUDGET_INPUT);
  assert.equal(result.outputText, COMMITTEE_BUDGET_EXPECTED);
  assert.equal(
    COMMITTEE_BUDGET_INPUT.split('\n\n').length,
    COMMITTEE_BUDGET_EXPECTED.split('\n\n').length
  );
  assert.equal(result.appliedCandidates.length, 19);
  assert.equal(result.passesExecuted, 2);
});

test('committee budget: every applied edit is attributed to its intended rule', () => {
  const result = run(COMMITTEE_BUDGET_INPUT);
  const actual = result.appliedCandidates.map((candidate) => editKey(candidate)).sort();
  const expected = COMMITTEE_BUDGET_EDITS.map((edit) => editKey(edit)).sort();
  assert.deepEqual(actual, expected);
  assert.equal(COMMITTEE_BUDGET_EDITS.length, 19);
});

test('committee budget: dangling modifier stays advisory with three author revisions', () => {
  const result = run(COMMITTEE_BUDGET_INPUT);
  assert.equal(result.suggestedCandidates.length, 1);
  assert.equal(result.suggestedCandidates[0].ruleId, 'SYN-DANG-PERF-INTR-001');
  assert.equal(result.suggestedCandidates[0].original, 'Having finished the review');
  const advisory = result.stylisticAdvisories?.find((a) => a.kind === 'dangling_modifier');
  assert.ok(advisory, 'expected a dangling-modifier advisory');
  assert.equal(advisory.ruleId, 'STYLE-DANGLING-001');
  assert.equal(advisory.suggestions.length, 3);
  assert.ok(advisory.suggestions.some((s) => s.includes('The review was finished, and the report was sent')));

  const adopted = COMMITTEE_BUDGET_EXPECTED.replace(
    'Having finished the review, the report was sent to the dean, whose signature was missing.',
    'The review was finished, and the report was sent to the dean, whose signature was missing.'
  );
  const adoptedResult = run(adopted);
  assert.equal(adoptedResult.outputText, adopted);
  assert.equal(adoptedResult.appliedCandidates.length, 0);
});

test('committee budget: spelling suggestions do not fire on "don\'t" and ownership conflicts stay suppressed', () => {
  const result = run(COMMITTEE_BUDGET_INPUT);
  assert.equal(
    result.suggestedCandidates.some((c) => c.ruleId === 'BC-SPELL-SUGGEST-001'),
    false,
    'contraction "don\'t" must never receive a spelling suggestion'
  );
  const suppressed = result.suppressedCandidates.map((c) => c.ruleId);
  assert.ok(suppressed.includes('BC-SVA-SINGULAR-001'), 'neither...nor ownership drops generic singular SVA');
  assert.ok(suppressed.includes('SPELL-IRREGARDLESS-001'), 'USAGE-IRREGARDLESS-001 owns irregardless');
});

test('committee budget: corrected target is a fixed point', () => {
  const result = run(COMMITTEE_BUDGET_EXPECTED);
  assert.equal(result.hasChanged, false);
  assert.equal(result.outputText, COMMITTEE_BUDGET_EXPECTED);
  assert.equal(result.appliedCandidates.length, 0);
});

test('committee budget: clean lookalike controls stay unchanged and repeated runs are deterministic', () => {
  for (const sentence of COMMITTEE_BUDGET_CONTROLS) {
    const result = run(sentence);
    assert.equal(result.outputText, sentence, `control changed: ${sentence}`);
    assert.equal(result.appliedCandidates.length, 0, `control received applied edits: ${sentence}`);
  }
  const first = run(COMMITTEE_BUDGET_INPUT);
  const second = run(COMMITTEE_BUDGET_INPUT);
  assert.equal(second.outputText, first.outputText);
  assert.deepEqual(
    second.appliedCandidates.map((c) => `${c.ruleId}:${c.original}->${c.replacement}`),
    first.appliedCandidates.map((c) => `${c.ruleId}:${c.original}->${c.replacement}`)
  );
});

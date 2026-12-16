import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig, EngineResult } from '../types';
import {
  MOTHER_CASES,
  MOTHER_FULL,
  MOTHER_PARAGRAPHS,
  MotherCase,
} from './fixtures/motherOfAllTests';

const engine = new IdiomOptimaEngine();

const SPEC: EngineConfig = { mode: 'autoApply', minAutoApplyConfidence: 0.98 };
const DEFAULT: EngineConfig = { mode: 'autoApply' };

const run = (text: string, config: EngineConfig = SPEC): EngineResult =>
  engine.process(text, config);

const describe = (testCase: MotherCase): string =>
  `${testCase.id} [${testCase.family}]\n  source: ${JSON.stringify(testCase.source)}\n  wanted: ${JSON.stringify(testCase.target)}`;

function collectFailures(
  cases: MotherCase[],
  config: EngineConfig = SPEC
): string[] {
  const failures: string[] = [];
  for (const testCase of cases) {
    const result = run(testCase.source, config);
    if (result.outputText !== testCase.target) {
      failures.push(
        `${describe(testCase)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${JSON.stringify(
          result.appliedCandidates.map((c) => c.ruleId)
        )}`
      );
    }
  }
  return failures;
}

// ---------------------------------------------------------------------------
// Golden direction: every seeded error is corrected to its target.
// ---------------------------------------------------------------------------

test('mother: auto-fix cases reach the golden target', () => {
  const cases = MOTHER_CASES.filter((c) => c.tier === 'auto');
  const failures = collectFailures(cases);
  assert.deepEqual(
    failures,
    [],
    `${failures.length}/${cases.length} auto cases failed:\n\n${failures.join('\n\n')}`
  );
});

// ---------------------------------------------------------------------------
// Precision direction: judgment calls and correct prose are left alone.
// ---------------------------------------------------------------------------

test('mother: suggestion-only cases do not change the text', () => {
  const cases = MOTHER_CASES.filter((c) => c.tier === 'suggest');
  const failures: string[] = [];
  for (const testCase of cases) {
    const result = run(testCase.source);
    if (result.outputText !== testCase.target) {
      failures.push(
        `${describe(testCase)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${JSON.stringify(
          result.appliedCandidates.map((c) => c.ruleId)
        )}`
      );
    }
  }
  assert.deepEqual(failures, [], failures.join('\n\n'));
});

test('mother: concision is suggested but never auto-applied', () => {
  const cases = MOTHER_CASES.filter((c) => c.tier === 'out-of-scope');
  const failures: string[] = [];
  for (const testCase of cases) {
    const result = run(testCase.source, DEFAULT);
    if (result.outputText !== testCase.source) {
      failures.push(
        `${describe(testCase)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${JSON.stringify(
          result.appliedCandidates.map((c) => c.ruleId)
        )}`
      );
    }
    if (!result.suggestedCandidates.some((c) => c.replacement && c.replacement !== c.original)) {
      failures.push(`${describe(testCase)}\n  expected a concision suggestion, got none`);
    }
  }
  assert.deepEqual(failures, [], failures.join('\n\n'));
});

test('mother: must-not-change cases are untouched', () => {
  const cases = MOTHER_CASES.filter((c) => c.tier === 'nochange');
  const failures: string[] = [];
  for (const testCase of cases) {
    const result = run(testCase.source, DEFAULT);
    if (result.outputText !== testCase.target) {
      failures.push(
        `${describe(testCase)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${JSON.stringify(
          result.appliedCandidates.map((c) => c.ruleId)
        )}`
      );
    }
    assert.equal(
      result.appliedCandidates.length,
      0,
      `${testCase.id} was silently edited: ${result.appliedCandidates
        .map((c) => `${c.ruleId} ${JSON.stringify(c.original)} -> ${JSON.stringify(c.replacement)}`)
        .join(', ')}`
    );
  }
  assert.deepEqual(failures, [], failures.join('\n\n'));
});

// ---------------------------------------------------------------------------
// Fixed point: the corrected passage is a fixed point of the engine.
//
// This is the single most important invariant. If any rule fires on its own
// target, the engine will keep "fixing" correct prose. Run at the production
// default (0.95) so a low-confidence auto rule cannot hide.
// ---------------------------------------------------------------------------

for (const paragraph of MOTHER_PARAGRAPHS) {
  test(`mother: fixed point ${paragraph.id}`, () => {
    const result = run(paragraph.target, DEFAULT);
    assert.equal(
      result.outputText,
      paragraph.target,
      `${paragraph.id} changed its own target:\n` +
        result.appliedCandidates
          .map(
            (c) =>
              `  ${c.ruleId} ${JSON.stringify(c.original)} -> ${JSON.stringify(c.replacement)} (${c.confidence})`
          )
          .join('\n')
    );
    assert.equal(result.appliedCandidates.length, 0);
  });
}

test('mother: full passage is a fixed point', () => {
  const result = run(MOTHER_FULL.target, DEFAULT);
  assert.equal(
    result.outputText,
    MOTHER_FULL.target,
    'the corrected full passage was edited again:\n' +
      result.appliedCandidates
        .map(
          (c) =>
            `  ${c.ruleId} ${JSON.stringify(c.original)} -> ${JSON.stringify(c.replacement)} (${c.confidence})`
        )
        .join('\n')
  );
});

test('mother: corrections are idempotent', () => {
  const first = run(MOTHER_FULL.source, SPEC);
  const second = run(first.outputText, SPEC);
  assert.equal(
    second.outputText,
    first.outputText,
    'a second pass over the corrected text changed it:\n' +
      second.appliedCandidates
        .map((c) => `  ${c.ruleId} ${JSON.stringify(c.original)} -> ${JSON.stringify(c.replacement)}`)
        .join('\n')
  );
});

// ---------------------------------------------------------------------------
// Protected spans survive every rule source.
// ---------------------------------------------------------------------------

test('mother: protected spans are byte-identical after a full run', () => {
  const result = run(MOTHER_FULL.source, SPEC);
  const spans = [
    '"The results is always bad, and the committee have their reasons."',
    'https://example.com/a_b?x=1',
    'The finding[^1] was replicated.',
    '`p < 0.05`',
    'The team\u2019s analysis\u2014though preliminary\u2014was sound.',
  ];
  for (const span of spans) {
    assert.ok(
      result.outputText.includes(span),
      `protected span did not survive: ${JSON.stringify(span)}\noutput: ${JSON.stringify(result.outputText)}`
    );
  }
  const quoted = run('The author wrote, "The results is always bad."');
  assert.equal(quoted.outputText, 'The author wrote, "The results is always bad."');
});

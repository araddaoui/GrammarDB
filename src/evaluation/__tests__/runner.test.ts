import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../../engine/engine';
import { GrammarCorpusValidationError } from '../corpus';
import { resolveGrammarEvaluationConfig, runGrammarEvaluation } from '../runner';
import { GrammarGoldCorpus } from '../types';

const corpus: GrammarGoldCorpus = {
  corpusId: 'runner-test',
  version: '0.0.1',
  status: 'seed-provisional',
  description: 'Tiny corpus for evaluation runner tests',
  cases: [
    {
      id: 'clean',
      split: 'dev',
      stratum: 'clean',
      input: 'This sentence is fine.',
      goldIssues: [],
    },
    {
      id: 'fixable',
      split: 'holdout',
      stratum: 'mechanical',
      input: 'Hello  world.',
      expectedOutput: 'Hello world.',
      goldIssues: [
        {
          id: 'double-space',
          start: 5,
          end: 7,
          original: '  ',
          accepted: [' '],
          category: 'PUN',
        },
      ],
    },
  ],
};

test('runner evaluates the real engine and reports splits, strata, and diagnostics', () => {
  const engine = new IdiomOptimaEngine();
  const report = runGrammarEvaluation(engine, corpus, { now: () => new Date(0) });

  assert.equal(report.generatedAt, new Date(0).toISOString());
  assert.equal(report.engineVersion, '0.2.0');
  assert.equal(report.metrics.documents, 2);
  assert.equal(report.metrics.targetIssues, 1);
  assert.equal(report.metrics.fixedIssues, 1);
  assert.equal(report.metrics.grossDeterministicResolution, 1);
  assert.equal(report.metrics.residualErrorBurden, 0);
  assert.equal(report.metrics.cleanControlChangeRate, 0);
  assert.equal(report.perSplit.map((s) => s.key).join(','), 'all,dev,holdout');
  assert.deepEqual(report.perStratum.map((s) => s.key).sort(), ['clean', 'mechanical']);
  assert.equal(report.outcomes.length, 2);
  assert.equal(report.outcomes[1].issues[0].status, 'fixed');
  assert.ok(report.outcomes[1].engine.appliedCandidateCount >= 1);
  assert.ok(report.outcomes[1].engine.appliedRuleIds.length >= 1);
});

test('runner resolves defaults to autoApply, 0.95, protectQuotes on, L1 off', () => {
  const config = resolveGrammarEvaluationConfig();
  assert.deepEqual(config, {
    mode: 'autoApply',
    minAutoApplyConfidence: 0.95,
    enableL1Support: false,
    protectQuotes: true,
    maxPasses: 3,
  });

  const overridden = resolveGrammarEvaluationConfig({
    mode: 'suggest',
    minAutoApplyConfidence: 0.98,
    enableL1Support: true,
    protectQuotes: false,
    maxPasses: 5,
  });
  assert.equal(overridden.mode, 'suggest');
  assert.equal(overridden.minAutoApplyConfidence, 0.98);
  assert.equal(overridden.enableL1Support, true);
  assert.equal(overridden.protectQuotes, false);
  assert.equal(overridden.maxPasses, 5);
});

test('runner fails closed when the corpus is invalid', () => {
  const engine = new IdiomOptimaEngine();
  const invalid = {
    ...corpus,
    cases: [{ ...corpus.cases[1], expectedOutput: 'Hello  world.' }],
  };
  assert.throws(() => runGrammarEvaluation(engine, invalid), GrammarCorpusValidationError);
});

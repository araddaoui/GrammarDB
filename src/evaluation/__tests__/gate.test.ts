import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { evaluateRuleGate } from '../gate';
import { GrammarEvaluationReport, GrammarRuleScorecardEntry } from '../types';

function entry(overrides: Partial<GrammarRuleScorecardEntry>): GrammarRuleScorecardEntry {
  return {
    ruleId: 'R-1',
    category: 'AGR',
    status: 'candidate',
    autoApply: true,
    opportunities: 1,
    fixed: 1,
    incorrect: 0,
    introduced: 0,
    appliedEdits: 1,
    documents: 1,
    precision: 1,
    ...overrides,
  };
}

function report(
  perRule: GrammarRuleScorecardEntry[],
  metrics: Partial<GrammarEvaluationReport['metrics']> = {}
): GrammarEvaluationReport {
  return {
    perRule,
    metrics: {
      mustNotChangeViolations: 0,
      cleanControlChangeRate: 0,
      ...metrics,
    },
  } as unknown as GrammarEvaluationReport;
}

test('gate passes a clean scorecard', () => {
  assert.deepEqual(evaluateRuleGate(report([entry({})])), { ok: true, violations: [] });
});

test('gate fails any incorrect or introduced rule edit', () => {
  const incorrect = evaluateRuleGate(report([entry({ incorrect: 1, fixed: 0, precision: 0 })]));
  assert.equal(incorrect.ok, false);
  assert.equal(incorrect.violations[0].kind, 'incorrect-rule-edit');

  const introduced = evaluateRuleGate(report([entry({ introduced: 1, precision: 0.5 })]));
  assert.equal(introduced.ok, false);
  assert.equal(introduced.violations[0].kind, 'introduced-rule-edit');
});

test('gate fails low precision for certified rules but not experimental ones', () => {
  const certified = evaluateRuleGate(
    report([entry({ status: 'candidate', fixed: 9, incorrect: 1, precision: 0.9 })])
  );
  assert.equal(certified.ok, false);
  assert.ok(certified.violations.some((v) => v.kind === 'low-rule-precision'));

  const experimental = evaluateRuleGate(
    report([entry({ status: 'experimental', fixed: 9, incorrect: 0, introduced: 0, precision: 0.9 })])
  );
  assert.equal(experimental.ok, true);
});

test('gate fails clean-control changes and must-not-change violations', () => {
  const control = evaluateRuleGate(report([], { cleanControlChangeRate: 0.1 }));
  assert.equal(control.ok, false);
  assert.equal(control.violations[0].kind, 'clean-control-change');

  const protectedSpan = evaluateRuleGate(report([], { mustNotChangeViolations: 2 }));
  assert.equal(protectedSpan.ok, false);
  assert.equal(protectedSpan.violations[0].kind, 'must-not-change-violation');
});

test('gate enforces the 95% resolution threshold when configured', () => {
  const clean = report([entry({})], { grossDeterministicResolution: 0.95 });
  assert.equal(evaluateRuleGate(clean, { minResolution: 0.95 }).ok, true);

  const below = report([entry({})], { grossDeterministicResolution: 0.94 });
  const result = evaluateRuleGate(below, { minResolution: 0.95 });
  assert.equal(result.ok, false);
  assert.equal(result.violations[0].kind, 'low-corpus-resolution');

  const missing = report([entry({})], { grossDeterministicResolution: null });
  assert.equal(evaluateRuleGate(missing, { minResolution: 0.95 }).ok, false);
});

test('gate enforces fixed point when configured', () => {
  const stable = report([entry({})]);
  stable.outcomes = [{ caseId: 'case-1', fixedPoint: true }] as typeof stable.outcomes;
  assert.equal(evaluateRuleGate(stable, { requireFixedPoint: true }).ok, true);

  const oscillating = report([entry({})]);
  oscillating.outcomes = [{ caseId: 'case-2', fixedPoint: false }] as typeof oscillating.outcomes;
  const result = evaluateRuleGate(oscillating, { requireFixedPoint: true });
  assert.equal(result.ok, false);
  assert.equal(result.violations[0].kind, 'non-fixed-point');
});

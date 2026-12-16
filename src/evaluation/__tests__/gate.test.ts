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

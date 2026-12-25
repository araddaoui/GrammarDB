import { GrammarEvaluationReport } from './types';

/**
 * CI gate over the per-rule evidence scorecard. The gate is deliberately
 * separate from the aggregate metrics: a document can gain accuracy overall
 * while one rule silently damages a clean span, and that is exactly the case
 * the deterministic layer must refuse.
 */
export interface RuleGateOptions {
  /** Minimum acceptable precision for a certified rule with opportunities. */
  minRulePrecision?: number;
  /** Minimum acceptable corpus-level deterministic resolution (e.g. 0.95). */
  minResolution?: number;
  /** Require every evaluated case to be a fixed point under re-application. */
  requireFixedPoint?: boolean;
}

export type RuleGateViolationKind =
  | 'incorrect-rule-edit'
  | 'introduced-rule-edit'
  | 'low-rule-precision'
  | 'must-not-change-violation'
  | 'clean-control-change'
  | 'low-corpus-resolution'
  | 'non-fixed-point';

export interface RuleGateViolation {
  kind: RuleGateViolationKind;
  ruleId?: string;
  detail: string;
}

export interface RuleGateResult {
  ok: boolean;
  violations: RuleGateViolation[];
}

export function evaluateRuleGate(
  report: GrammarEvaluationReport,
  options: RuleGateOptions = {}
): RuleGateResult {
  const minPrecision = options.minRulePrecision ?? 0.95;
  const violations: RuleGateViolation[] = [];

  for (const entry of report.perRule) {
    if (entry.incorrect > 0) {
      violations.push({
        kind: 'incorrect-rule-edit',
        ruleId: entry.ruleId,
        detail: `${entry.ruleId} produced ${entry.incorrect} incorrect edit(s)`,
      });
    }
    if (entry.introduced > 0) {
      violations.push({
        kind: 'introduced-rule-edit',
        ruleId: entry.ruleId,
        detail: `${entry.ruleId} introduced ${entry.introduced} edit(s) outside the gold spans`,
      });
    }
    if (
      entry.precision !== null &&
      entry.precision < minPrecision &&
      (entry.status === 'stable' || entry.status === 'candidate')
    ) {
      violations.push({
        kind: 'low-rule-precision',
        ruleId: entry.ruleId,
        detail: `${entry.ruleId} precision ${(entry.precision * 100).toFixed(1)}% < ${(
          minPrecision * 100
        ).toFixed(1)}%`,
      });
    }
  }

  if (report.metrics.mustNotChangeViolations > 0) {
    violations.push({
      kind: 'must-not-change-violation',
      detail: `${report.metrics.mustNotChangeViolations} must-not-change violation(s)`,
    });
  }
  if ((report.metrics.cleanControlChangeRate ?? 0) > 0) {
    violations.push({
      kind: 'clean-control-change',
      detail: `${(
        (report.metrics.cleanControlChangeRate ?? 0) * 100
      ).toFixed(1)}% of clean controls changed`,
    });
  }

  if (
    options.minResolution !== undefined &&
    report.metrics.grossDeterministicResolution !== null &&
    report.metrics.grossDeterministicResolution < options.minResolution
  ) {
    violations.push({
      kind: 'low-corpus-resolution',
      detail: `deterministic resolution ${(report.metrics.grossDeterministicResolution * 100).toFixed(1)}% < ${(options.minResolution * 100).toFixed(1)}%`,
    });
  }
  if (options.minResolution !== undefined && report.metrics.grossDeterministicResolution === null) {
    violations.push({
      kind: 'low-corpus-resolution',
      detail: 'deterministic resolution is n/a for a corpus with no target issues',
    });
  }

  if (options.requireFixedPoint) {
    for (const outcome of report.outcomes) {
      if (outcome.fixedPoint === false) {
        violations.push({
          kind: 'non-fixed-point',
          detail: `${outcome.caseId} changed again on re-application`,
        });
      }
    }
  }

  return { ok: violations.length === 0, violations };
}

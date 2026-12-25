import { IdiomOptimaEngine } from '../engine/engine';
import { DEFAULT_MIN_AUTO_APPLY_CONFIDENCE } from '../engine/policy';
import { CANONICAL_ENGINE_VERSION } from '../engine/version';
import {
  GOLD_SPLITS,
  GrammarCorpusValidationError,
  parseGrammarCorpus,
} from './corpus';
import {
  scoreGrammarOutput,
  summarizeGrammarCategories,
  summarizeGrammarOutcomes,
  summarizeGrammarSegment,
} from './scorer';
import { buildRuleScorecard } from './ruleScorecard';
import {
  GRAMMAR_STRATA,
  GrammarCaseOutcome,
  GrammarEvaluationConfig,
  GrammarEvaluationOptions,
  GrammarEvaluationReport,
  GrammarGoldCorpus,
} from './types';

export function resolveGrammarEvaluationConfig(
  options: GrammarEvaluationOptions = {}
): GrammarEvaluationConfig {
  return {
    mode: options.mode ?? 'autoApply',
    minAutoApplyConfidence:
      options.minAutoApplyConfidence ?? DEFAULT_MIN_AUTO_APPLY_CONFIDENCE,
    enableL1Support: options.enableL1Support ?? false,
    protectQuotes: options.protectQuotes ?? true,
    maxPasses: options.maxPasses ?? 3,
  };
}

/**
 * Evaluate the real deterministic engine on a validated gold corpus. The
 * scorer always examines the final output text, not intermediate candidates.
 */
export function runGrammarEvaluation(
  engine: IdiomOptimaEngine,
  corpus: GrammarGoldCorpus,
  options: GrammarEvaluationOptions = {}
): GrammarEvaluationReport {
  const validated = parseGrammarCorpus(corpus);
  if (!engine.getSchemaStatus().isValid) {
    throw new GrammarCorpusValidationError([
      'engine rule/exception schema is invalid: ' + engine.getSchemaStatus().errors.join('; '),
    ]);
  }

  const config = resolveGrammarEvaluationConfig(options);
  const startedAt = performance.now();
  const outcomes: GrammarCaseOutcome[] = validated.cases.map((c) => {
    const result = engine.process(c.input, {
      mode: config.mode,
      minAutoApplyConfidence: config.minAutoApplyConfidence,
      enableL1Support: config.enableL1Support,
      protectQuotes: config.protectQuotes,
      maxPasses: config.maxPasses,
    });
    const scored = scoreGrammarOutput(c, result.outputText);
    const replay = engine.process(result.outputText, {
      mode: config.mode,
      minAutoApplyConfidence: config.minAutoApplyConfidence,
      enableL1Support: config.enableL1Support,
      protectQuotes: config.protectQuotes,
      maxPasses: config.maxPasses,
    });

    return {
      ...scored,
      fixedPoint: !replay.hasChanged,
      engine: {
        appliedCandidateCount: result.appliedCandidates.length,
        suggestedCandidateCount: result.suggestedCandidates.length,
        suppressedCandidateCount: result.suppressedCandidates.length,
        appliedRuleIds: [...new Set(result.appliedCandidates.map((cand) => cand.ruleId))].sort(),
        passesExecuted: result.passesExecuted,
        processingTimeMs: result.processingTimeMs,
        editTrace: result.editTrace ?? [],
      },
    };
  });
  const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;

  const perSplit = [
    summarizeGrammarSegment('all', outcomes),
    ...GOLD_SPLITS.filter((split) => outcomes.some((o) => o.split === split)).map((split) =>
      summarizeGrammarSegment(split, outcomes.filter((o) => o.split === split))
    ),
  ];

  const perStratum = GRAMMAR_STRATA.filter((stratum) =>
    outcomes.some((o) => o.stratum === stratum)
  ).map((stratum) =>
    summarizeGrammarSegment(stratum, outcomes.filter((o) => o.stratum === stratum))
  );

  return {
    corpusId: validated.corpusId,
    corpusVersion: validated.version,
    corpusStatus: validated.status,
    engineVersion: CANONICAL_ENGINE_VERSION,
    generatedAt: (options.now ?? (() => new Date()))().toISOString(),
    durationMs,
    config,
    metrics: summarizeGrammarOutcomes(outcomes),
    perSplit,
    perStratum,
    perCategory: summarizeGrammarCategories(outcomes),
    perRule: buildRuleScorecard(outcomes, engine.getRules()),
    outcomes,
  };
}

import { effectiveRuleStatus } from './ruleLifecycle';
import { CorrectionCandidate, EngineConfig, Rule } from './types';

/**
 * Grammar-only deterministic scope. Style, concision and collocation are
 * deliberately excluded even when a rule is stable: they are not grammar
 * errors and must be suggested, never silently applied.
 */
export const OUT_OF_SCOPE_AUTO_APPLY_CATEGORIES = new Set(['STYLE', 'CONCISE', 'COLLOC']);

/**
 * Categories that count as grammar. Unknown categories fail closed: a rule
 * must declare one of these before its edits may be auto-applied.
 */
export const GRAMMAR_ONLY_CATEGORIES = new Set([
  'AGR',
  'TNS',
  'MODAL',
  'COND',
  'SYN',
  'ART',
  'NUM',
  'PREP',
  'PRON',
  'WORD',
  'ADV',
  'SPELL',
  'PUN',
  'USAGE',
  'L1-AR',
  'L1-FR',
]);

export type AutoApplyRejectionReason =
  | 'mode-not-auto-apply'
  | 'rule-disabled'
  | 'rule-deprecated'
  | 'rule-not-certified'
  | 'rule-opted-out'
  | 'suggestion-only'
  | 'out-of-scope-category'
  | 'discourse-tier'
  | 'below-confidence-threshold'
  | 'missing-negative-examples'
  | 'missing-positive-examples';

export interface AutoApplyDecision {
  eligible: boolean;
  reason: AutoApplyRejectionReason | null;
}

export function isGrammarOnlyCategory(category: string): boolean {
  return GRAMMAR_ONLY_CATEGORIES.has(category) && !OUT_OF_SCOPE_AUTO_APPLY_CATEGORIES.has(category);
}

/**
 * Single source of truth for auto-application. A rule must hold a certified
 * lifecycle status (`stable` or evidence-backed `candidate`), be backed by both
 * positive and negative examples, sit inside the grammar-only category set, and
 * clear the caller's confidence threshold. Anything else is suggestion-only.
 *
 * `experimental` is deliberately not certified: it means the rule has no
 * regression or corpus evidence yet, so its edits may be offered but never
 * silently applied.
 */
export function decideAutoApply(
  rule: Rule | undefined,
  candidate: CorrectionCandidate,
  config: EngineConfig,
  minAutoApplyConfidence: number
): AutoApplyDecision {
  if (config.mode !== 'autoApply') return { eligible: false, reason: 'mode-not-auto-apply' };
  if (!rule) return { eligible: false, reason: 'rule-not-certified' };
  if (!rule.enabled) return { eligible: false, reason: 'rule-disabled' };
  const status = effectiveRuleStatus(rule);
  if (status === 'deprecated') {
    return { eligible: false, reason: 'rule-deprecated' };
  }
  if (status !== 'stable' && status !== 'candidate') {
    return { eligible: false, reason: 'rule-not-certified' };
  }
  if (rule.autoApply === false) return { eligible: false, reason: 'rule-opted-out' };
  if (rule.action === 'suggest') return { eligible: false, reason: 'suggestion-only' };
  if (!isGrammarOnlyCategory(rule.category)) {
    return { eligible: false, reason: 'out-of-scope-category' };
  }
  if (rule.tier === 'tier3-discourse') {
    return { eligible: false, reason: 'discourse-tier' };
  }
  if (candidate.confidence < minAutoApplyConfidence) {
    return { eligible: false, reason: 'below-confidence-threshold' };
  }
  if ((rule.examples?.negative?.length ?? 0) === 0) {
    return { eligible: false, reason: 'missing-negative-examples' };
  }
  if ((rule.examples?.positive?.length ?? 0) === 0) {
    return { eligible: false, reason: 'missing-positive-examples' };
  }
  return { eligible: true, reason: null };
}

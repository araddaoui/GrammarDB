import { AppliedEditTrace, EngineMode } from '../engine/types';

export const GRAMMAR_CATEGORIES = [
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
] as const;

export type GrammarCategory = (typeof GRAMMAR_CATEGORIES)[number];

export const GRAMMAR_STRATA = ['clean', 'protected', 'mechanical', 'grammar', 'mixed'] as const;
export type GrammarStratum = (typeof GRAMMAR_STRATA)[number];

export type GrammarGoldSplit = 'dev' | 'holdout';
export type GrammarCorpusStatus = 'seed-provisional' | 'human-adjudicated';
export type GrammarIssueSeverity = 'minor' | 'major' | 'critical';

export interface GrammarGoldIssue {
  id: string;
  /** UTF-16 code-unit offset into the case input; inclusive. */
  start: number;
  /** UTF-16 code-unit offset into the case input; exclusive. */
  end: number;
  original: string;
  /** Complete replacement strings for the whole span. `""` means deletion. */
  accepted: string[];
  category: GrammarCategory;
  severity?: GrammarIssueSeverity;
  note?: string;
}

export interface MustNotChangeSpan {
  start: number;
  end: number;
  reason?: string;
}

export interface GrammarGoldCase {
  id: string;
  split: GrammarGoldSplit;
  stratum: GrammarStratum;
  input: string;
  goldIssues: GrammarGoldIssue[];
  mustNotChange?: MustNotChangeSpan[];
  /** Canonical output: each issue replaced with accepted[0]. Validated against the issues. */
  expectedOutput?: string;
  source?: string;
  tags?: string[];
  notes?: string;
}

export interface GrammarGoldCorpus {
  corpusId: string;
  version: string;
  status: GrammarCorpusStatus;
  description: string;
  createdAt?: string;
  cases: GrammarGoldCase[];
}

export interface GrammarEvaluationConfig {
  mode: EngineMode;
  minAutoApplyConfidence: number;
  enableL1Support: boolean;
  protectQuotes: boolean;
  maxPasses: number;
}

export interface GrammarEvaluationOptions {
  mode?: EngineMode;
  minAutoApplyConfidence?: number;
  enableL1Support?: boolean;
  protectQuotes?: boolean;
  maxPasses?: number;
  now?: () => Date;
}

export interface TextHunk {
  /** Input-coordinate start; for pure insertions start === end. */
  start: number;
  end: number;
  replacement: string;
}

export type IntroducedEditReason = 'outside-target-spans' | 'crossed-target-span';

export interface IntroducedEdit extends TextHunk {
  reason: IntroducedEditReason;
}

export type ScoredIssueStatus = 'fixed' | 'unfixed' | 'incorrect';

export interface ScoredGrammarIssue {
  issueId: string;
  category: GrammarCategory;
  severity?: GrammarIssueSeverity;
  start: number;
  end: number;
  original: string;
  accepted: string[];
  status: ScoredIssueStatus;
  actualReplacement: string;
  crossedByEdit: boolean;
}

export interface EngineDiagnostics {
  appliedCandidateCount: number;
  suggestedCandidateCount: number;
  suppressedCandidateCount: number;
  appliedRuleIds: string[];
  passesExecuted: number;
  processingTimeMs: number;
  /** Ordered auto-applied edits; used for per-rule attribution. */
  editTrace?: AppliedEditTrace[];
}

export interface ScoredGrammarCase {
  caseId: string;
  split: GrammarGoldSplit;
  stratum: GrammarStratum;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  issues: ScoredGrammarIssue[];
  diffHunks: TextHunk[];
  introducedEdits: IntroducedEdit[];
  mustNotChangeViolations: TextHunk[];
  residualErrors: number;
  cleanControlChanged: boolean;
  exactCanonicalOutput: boolean;
}

export interface GrammarCaseOutcome extends ScoredGrammarCase {
  engine: EngineDiagnostics;
  /** True when re-processing the engine output applies no further edits. */
  fixedPoint?: boolean;
}

export interface GrammarEvaluationMetrics {
  documents: number;
  targetDocuments: number;
  controlDocuments: number;
  controlDocumentsChanged: number;
  protectedControls: number;
  protectedControlsChanged: number;
  targetIssues: number;
  fixedIssues: number;
  unfixedIssues: number;
  incorrectIssues: number;
  introducedEdits: number;
  residualErrors: number;
  grossDeterministicResolution: number | null;
  residualErrorBurden: number | null;
  netErrorReduction: number | null;
  autoApplyPrecision: number;
  introducedEditRate: number;
  cleanControlChangeRate: number | null;
  cleanControlStability: number | null;
  documentNoResidualRate: number;
  documentsNeedingReviewRate: number;
  targetDocumentNoResidualRate: number | null;
  mustNotChangeViolations: number;
  outputExactRate: number;
  averageAppliedCandidates: number;
  averageProcessingTimeMs: number;
}

export interface GrammarSegmentMetrics {
  key: string;
  documents: number;
  targetDocuments: number;
  targetIssues: number;
  fixedIssues: number;
  unfixedIssues: number;
  incorrectIssues: number;
  introducedEdits: number;
  residualErrors: number;
  grossDeterministicResolution: number | null;
  residualErrorBurden: number | null;
  autoApplyPrecision: number;
  cleanControlChangeRate: number | null;
  documentNoResidualRate: number;
}

export interface GrammarCategoryMetrics {
  category: GrammarCategory;
  total: number;
  fixed: number;
  unfixed: number;
  incorrect: number;
  grossDeterministicResolution: number | null;
}

export interface GrammarRuleScorecardEntry {
  ruleId: string;
  category: string | null;
  status: string | null;
  autoApply: boolean | null;
  /** Distinct gold issues whose span was touched by this rule's applied edits. */
  opportunities: number;
  fixed: number;
  incorrect: number;
  /** Introduced edits attributed to this rule. */
  introduced: number;
  /** Number of applied edit events (not distinct issues). */
  appliedEdits: number;
  /** Cases in which the rule applied at least one edit. */
  documents: number;
  /** fixed / (fixed + incorrect + introduced); null when the rule made no scored edit. */
  precision: number | null;
}

export interface GrammarEvaluationReport {
  corpusId: string;
  corpusVersion: string;
  corpusStatus: GrammarCorpusStatus;
  engineVersion: string;
  generatedAt: string;
  durationMs: number;
  config: GrammarEvaluationConfig;
  metrics: GrammarEvaluationMetrics;
  perSplit: GrammarSegmentMetrics[];
  perStratum: GrammarSegmentMetrics[];
  perCategory: GrammarCategoryMetrics[];
  perRule: GrammarRuleScorecardEntry[];
  outcomes: GrammarCaseOutcome[];
}

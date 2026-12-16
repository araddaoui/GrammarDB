import { computeTextHunks, isWhitespaceOnly } from './diff';
import { expectedOutputForCase } from './corpus';
import {
  GRAMMAR_CATEGORIES,
  GrammarCaseOutcome,
  GrammarCategoryMetrics,
  GrammarEvaluationMetrics,
  GrammarGoldCase,
  GrammarGoldIssue,
  GrammarSegmentMetrics,
  IntroducedEdit,
  ScoredGrammarCase,
  ScoredGrammarIssue,
  TextHunk,
} from './types';

interface IssueSpan {
  start: number;
  end: number;
}

export interface HunkAssignment {
  hunk: TextHunk;
  /** The gold issue this hunk is attributed to, or null when it is introduced. */
  issue: GrammarGoldIssue | null;
  /** True when a pure-deletion hunk was clamped to the issue span over boundary whitespace. */
  clamped: boolean;
  /** Populated only when `issue` is null. */
  introduced: IntroducedEdit | null;
}

export interface HunkAssignmentResult {
  assignments: HunkAssignment[];
  byIssue: Map<string, HunkAssignment[]>;
  introducedEdits: IntroducedEdit[];
  crossedIssueIds: Set<string>;
}

function hunkInsideIssue(hunk: TextHunk, issue: IssueSpan): boolean {
  if (hunk.start === hunk.end) {
    return hunk.start >= issue.start && hunk.start <= issue.end;
  }
  return hunk.start >= issue.start && hunk.end <= issue.end;
}

function hunkTouchesSpan(hunk: TextHunk, span: IssueSpan): boolean {
  if (hunk.start === hunk.end) {
    return hunk.start >= span.start && hunk.start <= span.end;
  }
  return Math.max(hunk.start, span.start) < Math.min(hunk.end, span.end);
}

/**
 * Pick the unique issue that fully contains a hunk. Insertions on a shared
 * boundary between two adjacent issue spans are treated as crossing rather
 * than guessed into one of them.
 */
function containingIssue(hunk: TextHunk, issues: GrammarGoldIssue[]): GrammarGoldIssue | null {
  const candidates = issues.filter((issue) => hunkInsideIssue(hunk, issue));
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const strictlyInside = candidates.filter(
    (issue) => hunk.start > issue.start && hunk.start < issue.end
  );
  return strictlyInside.length === 1 ? strictlyInside[0] : null;
}

/**
 * Edits at a whitespace boundary are alignment-ambiguous: deleting " word"
 * and "word " produce the same output, and inserting " had" before the space
 * is the same correction as inserting "had " after it. If a plain deletion or
 * insertion sits just outside a gold issue with only whitespace in between,
 * shift/clamp the hunk to the span and attribute it to that issue when the
 * transformation is exactly equivalent. Returns the adjusted hunk when
 * exactly one issue matches.
 */
function adjustBoundaryHunkToIssue(
  input: string,
  hunk: TextHunk,
  issues: GrammarGoldIssue[]
): { issue: GrammarGoldIssue; adjusted: TextHunk } | null {
  if (hunk.replacement === '' && hunk.start < hunk.end) {
    const candidates = issues.filter((issue) => {
      if (hunk.end <= issue.start || hunk.start >= issue.end) return false;
      const leftOverhang = hunk.start < issue.start ? input.slice(hunk.start, issue.start) : '';
      const rightOverhang = hunk.end > issue.end ? input.slice(issue.end, hunk.end) : '';
      return isWhitespaceOnly(leftOverhang) && isWhitespaceOnly(rightOverhang);
    });
    if (candidates.length !== 1) return null;
    const issue = candidates[0];
    return {
      issue,
      adjusted: {
        start: Math.max(hunk.start, issue.start),
        end: Math.min(hunk.end, issue.end),
        replacement: '',
      },
    };
  }

  if (hunk.start === hunk.end && hunk.replacement !== '') {
    const candidates: Array<{ issue: GrammarGoldIssue; adjusted: TextHunk }> = [];
    for (const issue of issues) {
      if (hunk.start < issue.start) {
        const gap = input.slice(hunk.start, issue.start);
        if (!isWhitespaceOnly(gap)) continue;
        const combined = hunk.replacement + gap;
        if (!combined.startsWith(gap)) continue;
        candidates.push({
          issue,
          adjusted: {
            start: issue.start,
            end: issue.start,
            replacement: combined.slice(gap.length),
          },
        });
      } else if (hunk.start > issue.end) {
        const gap = input.slice(issue.end, hunk.start);
        if (!isWhitespaceOnly(gap)) continue;
        if (!hunk.replacement.endsWith(gap)) continue;
        candidates.push({
          issue,
          adjusted: {
            start: issue.end,
            end: issue.end,
            replacement: gap + hunk.replacement.slice(0, hunk.replacement.length - gap.length),
          },
        });
      }
    }
    return candidates.length === 1 ? candidates[0] : null;
  }

  return null;
}

function applyHunksToSpan(input: string, issue: GrammarGoldIssue, hunks: TextHunk[]): string {
  const sorted = [...hunks].sort((a, b) => a.start - b.start || a.end - b.end);
  let out = '';
  let cursor = issue.start;
  for (const hunk of sorted) {
    out += input.slice(cursor, hunk.start) + hunk.replacement;
    cursor = Math.max(cursor, hunk.end);
  }
  return out + input.slice(cursor, issue.end);
}

/**
 * Attribute every diff hunk to a gold issue or to the introduced-edit bucket.
 * This is the single source of truth for the fixed/unfixed/incorrect
 * classification and is shared by the scorer and the per-rule scorecard.
 */
export function assignHunksToIssues(
  input: string,
  issues: GrammarGoldIssue[],
  hunks: TextHunk[]
): HunkAssignmentResult {
  const byIssue = new Map<string, HunkAssignment[]>();
  for (const issue of issues) byIssue.set(issue.id, []);

  const assignments: HunkAssignment[] = [];
  const introducedEdits: IntroducedEdit[] = [];
  const crossedIssueIds = new Set<string>();

  for (const hunk of hunks) {
    const owner = containingIssue(hunk, issues);
    if (owner) {
      const assignment: HunkAssignment = { hunk, issue: owner, clamped: false, introduced: null };
      assignments.push(assignment);
      byIssue.get(owner.id)!.push(assignment);
      continue;
    }

    const adjusted = adjustBoundaryHunkToIssue(input, hunk, issues);
    if (adjusted) {
      const assignment: HunkAssignment = {
        hunk: adjusted.adjusted,
        issue: adjusted.issue,
        clamped: true,
        introduced: null,
      };
      assignments.push(assignment);
      byIssue.get(adjusted.issue.id)!.push(assignment);
      continue;
    }

    const touched = issues.filter((issue) => hunkTouchesSpan(hunk, issue));
    for (const issue of touched) crossedIssueIds.add(issue.id);
    const introduced: IntroducedEdit = {
      ...hunk,
      reason: touched.length > 0 ? 'crossed-target-span' : 'outside-target-spans',
    };
    introducedEdits.push(introduced);
    assignments.push({ hunk, issue: null, clamped: false, introduced });
  }

  return { assignments, byIssue, introducedEdits, crossedIssueIds };
}

/**
 * Score one final output against the gold annotations. This is the single
 * source of truth for fixed/unfixed/incorrect issue classification and for
 * introduced-edit detection. It does not call the engine.
 */
export function scoreGrammarOutput(c: GrammarGoldCase, actualOutput: string): ScoredGrammarCase {
  const hunks = computeTextHunks(c.input, actualOutput);
  const { byIssue: assigned, introducedEdits, crossedIssueIds } = assignHunksToIssues(
    c.input,
    c.goldIssues,
    hunks
  );

  const issues: ScoredGrammarIssue[] = c.goldIssues.map((issue) => {
    const issueHunks = assigned.get(issue.id)!;
    const crossedByEdit = crossedIssueIds.has(issue.id);
    const actualReplacement =
      issueHunks.length > 0
        ? applyHunksToSpan(
            c.input,
            issue,
            issueHunks.map((entry) => entry.hunk)
          )
        : issue.original;

    let status: ScoredGrammarIssue['status'];
    if (crossedByEdit) {
      status = 'incorrect';
    } else if (issueHunks.length === 0) {
      status = 'unfixed';
    } else {
      const exact = issue.accepted.includes(actualReplacement);
      const boundaryAdjusted =
        issueHunks.some((entry) => entry.clamped) &&
        issue.accepted.some((accepted) => accepted.trim() === actualReplacement.trim());
      status = exact || boundaryAdjusted ? 'fixed' : 'incorrect';
    }

    return {
      issueId: issue.id,
      category: issue.category,
      severity: issue.severity,
      start: issue.start,
      end: issue.end,
      original: issue.original,
      accepted: [...issue.accepted],
      status,
      actualReplacement,
      crossedByEdit,
    };
  });

  const mustNotChangeViolations = hunks.filter((hunk) =>
    (c.mustNotChange ?? []).some((span) => hunkTouchesSpan(hunk, span))
  );

  const expectedOutput = expectedOutputForCase(c);
  const residualTargetIssues = issues.filter((issue) => issue.status !== 'fixed').length;

  return {
    caseId: c.id,
    split: c.split,
    stratum: c.stratum,
    input: c.input,
    expectedOutput,
    actualOutput,
    issues,
    diffHunks: hunks,
    introducedEdits,
    mustNotChangeViolations,
    residualErrors: residualTargetIssues + introducedEdits.length,
    cleanControlChanged: c.goldIssues.length === 0 && hunks.length > 0,
    exactCanonicalOutput: actualOutput === expectedOutput,
  };
}

function round(value: number, dp = 4): number {
  const factor = Math.pow(10, dp);
  return Math.round(value * factor) / factor;
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : round(numerator / denominator);
}

function safeRate(numerator: number, denominator: number, fallback: number): number {
  return denominator === 0 ? fallback : round(numerator / denominator);
}

export function summarizeGrammarOutcomes(outcomes: GrammarCaseOutcome[]): GrammarEvaluationMetrics {
  const documents = outcomes.length;
  const targetOutcomes = outcomes.filter((o) => o.issues.length > 0);
  const controlOutcomes = outcomes.filter((o) => o.issues.length === 0);
  const protectedOutcomes = outcomes.filter((o) => o.stratum === 'protected');

  let fixedIssues = 0;
  let unfixedIssues = 0;
  let incorrectIssues = 0;
  let introducedEdits = 0;
  let residualErrors = 0;
  let mustNotChangeViolations = 0;
  let exactOutputs = 0;
  let appliedCandidates = 0;
  let processingTimeMs = 0;

  for (const outcome of outcomes) {
    for (const issue of outcome.issues) {
      if (issue.status === 'fixed') fixedIssues++;
      else if (issue.status === 'unfixed') unfixedIssues++;
      else incorrectIssues++;
    }
    introducedEdits += outcome.introducedEdits.length;
    residualErrors += outcome.residualErrors;
    mustNotChangeViolations += outcome.mustNotChangeViolations.length;
    if (outcome.exactCanonicalOutput) exactOutputs++;
    appliedCandidates += outcome.engine.appliedCandidateCount;
    processingTimeMs += outcome.engine.processingTimeMs;
  }

  const targetIssues = fixedIssues + unfixedIssues + incorrectIssues;
  const controlDocumentsChanged = controlOutcomes.filter((o) => o.cleanControlChanged).length;
  const protectedChanged = protectedOutcomes.filter((o) => o.cleanControlChanged).length;
  const noResidualDocuments = outcomes.filter((o) => o.residualErrors === 0).length;
  const targetNoResidual = targetOutcomes.filter((o) => o.residualErrors === 0).length;
  const editEvents = fixedIssues + incorrectIssues + introducedEdits;
  const cleanControlChangeRate =
    controlOutcomes.length === 0 ? null : round(controlDocumentsChanged / controlOutcomes.length);

  return {
    documents,
    targetDocuments: targetOutcomes.length,
    controlDocuments: controlOutcomes.length,
    controlDocumentsChanged,
    protectedControls: protectedOutcomes.length,
    protectedControlsChanged: protectedChanged,
    targetIssues,
    fixedIssues,
    unfixedIssues,
    incorrectIssues,
    introducedEdits,
    residualErrors,
    grossDeterministicResolution: ratio(fixedIssues, targetIssues),
    residualErrorBurden: ratio(residualErrors, targetIssues),
    netErrorReduction: targetIssues === 0 ? null : round((targetIssues - residualErrors) / targetIssues),
    autoApplyPrecision: editEvents === 0 ? 1 : round(fixedIssues / editEvents),
    introducedEditRate: editEvents === 0 ? 0 : round(introducedEdits / editEvents),
    cleanControlChangeRate,
    cleanControlStability: cleanControlChangeRate === null ? null : round(1 - cleanControlChangeRate),
    documentNoResidualRate: safeRate(noResidualDocuments, documents, 0),
    documentsNeedingReviewRate: round(1 - safeRate(noResidualDocuments, documents, 0)),
    targetDocumentNoResidualRate: ratio(targetNoResidual, targetOutcomes.length),
    mustNotChangeViolations,
    outputExactRate: safeRate(exactOutputs, documents, 0),
    averageAppliedCandidates: documents === 0 ? 0 : round(appliedCandidates / documents, 2),
    averageProcessingTimeMs: documents === 0 ? 0 : round(processingTimeMs / documents, 2),
  };
}

export function summarizeGrammarSegment(
  key: string,
  outcomes: GrammarCaseOutcome[]
): GrammarSegmentMetrics {
  const m = summarizeGrammarOutcomes(outcomes);
  return {
    key,
    documents: m.documents,
    targetDocuments: m.targetDocuments,
    targetIssues: m.targetIssues,
    fixedIssues: m.fixedIssues,
    unfixedIssues: m.unfixedIssues,
    incorrectIssues: m.incorrectIssues,
    introducedEdits: m.introducedEdits,
    residualErrors: m.residualErrors,
    grossDeterministicResolution: m.grossDeterministicResolution,
    residualErrorBurden: m.residualErrorBurden,
    autoApplyPrecision: m.autoApplyPrecision,
    cleanControlChangeRate: m.cleanControlChangeRate,
    documentNoResidualRate: m.documentNoResidualRate,
  };
}

export function summarizeGrammarCategories(
  outcomes: GrammarCaseOutcome[]
): GrammarCategoryMetrics[] {
  const counts = new Map<
    string,
    { total: number; fixed: number; unfixed: number; incorrect: number }
  >();
  for (const category of GRAMMAR_CATEGORIES) {
    counts.set(category, { total: 0, fixed: 0, unfixed: 0, incorrect: 0 });
  }
  for (const outcome of outcomes) {
    for (const issue of outcome.issues) {
      const entry = counts.get(issue.category)!;
      entry.total++;
      entry[issue.status]++;
    }
  }
  return GRAMMAR_CATEGORIES.map((category) => {
    const c = counts.get(category)!;
    return {
      category,
      total: c.total,
      fixed: c.fixed,
      unfixed: c.unfixed,
      incorrect: c.incorrect,
      grossDeterministicResolution: ratio(c.fixed, c.total),
    };
  }).filter((entry) => entry.total > 0);
}

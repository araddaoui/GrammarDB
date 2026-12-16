import { AppliedEditTrace, Rule } from '../engine/types';
import { assignHunksToIssues } from './scorer';
import {
  GrammarCaseOutcome,
  GrammarGoldIssue,
  GrammarRuleScorecardEntry,
  TextHunk,
} from './types';

export const UNATTRIBUTED_RULE_ID = '(unattributed)';

interface ReplayedEdit {
  ruleId: string;
  originalStart: number;
  originalEnd: number;
  replacement: string;
}

interface ReplayResult {
  text: string;
  /** Original input offset for each character of the rebuilt text. */
  origin: number[];
  edits: ReplayedEdit[];
}

/**
 * Map each character of `replacement` back to an original input offset. Shared
 * prefix and suffix characters keep the origin of the characters they replace,
 * so a later edit that starts inside or after a replacement still maps back to
 * the right place in the original text. Without this, every character of a
 * replacement would collapse onto one anchor and a following pass's edit would
 * swallow unrelated original text.
 */
function replacementOrigins(
  removed: number[],
  original: string,
  replacement: string,
  boundaryAnchor: number
): number[] {
  if (removed.length === 0) {
    return new Array<number>(replacement.length).fill(boundaryAnchor);
  }
  if (replacement.length === 0) return [];

  let prefix = 0;
  while (
    prefix < original.length &&
    prefix < replacement.length &&
    original[prefix] === replacement[prefix]
  ) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < original.length - prefix &&
    suffix < replacement.length - prefix &&
    original[original.length - 1 - suffix] === replacement[replacement.length - 1 - suffix]
  ) {
    suffix++;
  }

  const origins: number[] = [];
  for (let index = 0; index < prefix; index++) {
    origins.push(removed[index]);
  }

  const middleReplacementLength = replacement.length - prefix - suffix;
  const middleRemoved = removed.slice(prefix, removed.length - suffix);
  for (let index = 0; index < middleReplacementLength; index++) {
    if (middleRemoved.length > 0) {
      const sourceIndex = Math.min(
        middleRemoved.length - 1,
        Math.floor((index * middleRemoved.length) / middleReplacementLength)
      );
      origins.push(middleRemoved[sourceIndex]);
    } else {
      // Pure insertion inside the replacement: anchor it at the boundary
      // between the preserved prefix and suffix.
      const anchor =
        prefix > 0
          ? removed[prefix - 1] + 1
          : removed[0];
      origins.push(anchor);
    }
  }

  for (let index = removed.length - suffix; index < removed.length; index++) {
    origins.push(removed[index]);
  }
  return origins;
}

/**
 * Replay the engine's applied-edit trace and map every edit back to original
 * input coordinates. This is what lets the scorecard say which rule produced a
 * final diff hunk, even after several passes have shifted the offsets.
 */
export function replayEditTrace(originalText: string, trace: AppliedEditTrace[]): ReplayResult {
  let text = originalText;
  let origin = Array.from({ length: text.length }, (_, index) => index);
  const edits: ReplayedEdit[] = [];

  for (const edit of trace) {
    if (edit.start < 0 || edit.end < edit.start || edit.end > text.length) continue;
    if (text.slice(edit.start, edit.end) !== edit.original) continue;

    const removed = origin.slice(edit.start, edit.end);
    const boundaryAnchor = origin[edit.start] ?? originalText.length;
    const anchor = removed.length > 0 ? Math.min(...removed) : boundaryAnchor;
    const originalStart = removed.length > 0 ? Math.min(...removed) : anchor;
    const originalEnd = removed.length > 0 ? Math.max(...removed) + 1 : anchor;

    text = text.slice(0, edit.start) + edit.replacement + text.slice(edit.end);
    origin = origin
      .slice(0, edit.start)
      .concat(
        replacementOrigins(removed, edit.original, edit.replacement, boundaryAnchor),
        origin.slice(edit.end)
      );

    edits.push({
      ruleId: edit.ruleId,
      originalStart,
      originalEnd,
      replacement: edit.replacement,
    });
  }

  return { text, origin, edits };
}

function rulesForHunk(hunk: TextHunk, edits: ReplayedEdit[]): string[] {
  const rules = new Set<string>();
  for (const edit of edits) {
    const overlaps =
      hunk.start === hunk.end
        ? edit.originalStart <= hunk.start && edit.originalEnd >= hunk.start
        : Math.max(hunk.start, edit.originalStart) < Math.min(hunk.end, edit.originalEnd);
    if (overlaps) rules.add(edit.ruleId);
  }
  return [...rules];
}

interface RuleAccumulator {
  fixed: Set<string>;
  incorrect: Set<string>;
  introduced: number;
  appliedEdits: number;
  documents: Set<string>;
}

function accumulatorFor(map: Map<string, RuleAccumulator>, ruleId: string): RuleAccumulator {
  let entry = map.get(ruleId);
  if (!entry) {
    entry = {
      fixed: new Set<string>(),
      incorrect: new Set<string>(),
      introduced: 0,
      appliedEdits: 0,
      documents: new Set<string>(),
    };
    map.set(ruleId, entry);
  }
  return entry;
}

/**
 * Build a per-rule scorecard from the final-output outcomes. Precision is
 * fixed / (fixed + incorrect + introduced), counting distinct gold issues a
 * rule touched rather than raw hunks so a multi-hunk fix is not over-credited.
 */
export function buildRuleScorecard(
  outcomes: GrammarCaseOutcome[],
  rules: Rule[] = []
): GrammarRuleScorecardEntry[] {
  const ruleById = new Map(rules.map((rule) => [rule.id, rule]));
  const stats = new Map<string, RuleAccumulator>();

  for (const outcome of outcomes) {
    const trace = outcome.engine.editTrace ?? [];
    if (trace.length === 0) continue;

    const replay = replayEditTrace(outcome.input, trace);
    for (const edit of replay.edits) {
      const entry = accumulatorFor(stats, edit.ruleId);
      entry.appliedEdits++;
      entry.documents.add(outcome.caseId);
    }

    const goldIssues: GrammarGoldIssue[] = outcome.issues.map((issue) => ({
      id: issue.issueId,
      start: issue.start,
      end: issue.end,
      original: issue.original,
      accepted: issue.accepted,
      category: issue.category,
      severity: issue.severity,
    }));
    const statusByIssue = new Map(outcome.issues.map((issue) => [issue.issueId, issue.status]));
    const { assignments } = assignHunksToIssues(outcome.input, goldIssues, outcome.diffHunks);

    for (let index = 0; index < assignments.length; index++) {
      const assignment = assignments[index];
      const rawHunk = outcome.diffHunks[index] ?? assignment.hunk;
      const rulesForEdit = rulesForHunk(rawHunk, replay.edits);
      if (rulesForEdit.length === 0) rulesForEdit.push(UNATTRIBUTED_RULE_ID);

      if (assignment.introduced) {
        for (const ruleId of rulesForEdit) {
          accumulatorFor(stats, ruleId).introduced++;
        }
        continue;
      }
      if (!assignment.issue) continue;

      const status = statusByIssue.get(assignment.issue.id);
      if (status !== 'fixed' && status !== 'incorrect') continue;
      for (const ruleId of rulesForEdit) {
        const entry = accumulatorFor(stats, ruleId);
        if (status === 'fixed') entry.fixed.add(assignment.issue.id);
        else entry.incorrect.add(assignment.issue.id);
      }
    }
  }

  return [...stats.entries()]
    .map(([ruleId, entry]): GrammarRuleScorecardEntry => {
      const rule = ruleById.get(ruleId);
      const opportunities = entry.fixed.size + entry.incorrect.size;
      const scored = opportunities + entry.introduced;
      return {
        ruleId,
        category: rule?.category ?? null,
        status: rule?.status ?? null,
        autoApply: rule?.autoApply ?? null,
        opportunities,
        fixed: entry.fixed.size,
        incorrect: entry.incorrect.size,
        introduced: entry.introduced,
        appliedEdits: entry.appliedEdits,
        documents: entry.documents.size,
        precision: scored === 0 ? null : Math.round((entry.fixed.size / scored) * 10000) / 10000,
      };
    })
    .sort((a, b) => {
      const precisionA = a.precision ?? -1;
      const precisionB = b.precision ?? -1;
      if (precisionA !== precisionB) return precisionA - precisionB;
      if (a.ruleId !== b.ruleId) return a.ruleId.localeCompare(b.ruleId);
      return b.appliedEdits - a.appliedEdits;
    });
}

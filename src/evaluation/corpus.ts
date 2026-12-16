import {
  GRAMMAR_CATEGORIES,
  GRAMMAR_STRATA,
  GrammarCategory,
  GrammarCorpusStatus,
  GrammarGoldCase,
  GrammarGoldCorpus,
  GrammarGoldIssue,
  GrammarGoldSplit,
  GrammarIssueSeverity,
  GrammarStratum,
} from './types';

export const GOLD_SPLITS: GrammarGoldSplit[] = ['dev', 'holdout'];
export const CORPUS_STATUSES: GrammarCorpusStatus[] = ['seed-provisional', 'human-adjudicated'];
export const ISSUE_SEVERITIES: GrammarIssueSeverity[] = ['minor', 'major', 'critical'];

export class GrammarCorpusValidationError extends Error {
  readonly errors: string[];
  constructor(errors: string[]) {
    super(`Invalid grammar gold corpus:\n - ${errors.join('\n - ')}`);
    this.name = 'GrammarCorpusValidationError';
    this.errors = errors;
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isOffset(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

/** Canonical expected output: apply accepted[0] to each issue in source order. */
export function canonicalExpectedOutput(
  input: string,
  goldIssues: Pick<GrammarGoldIssue, 'start' | 'end' | 'accepted'>[]
): string {
  const sorted = [...goldIssues].sort((a, b) => a.start - b.start);
  let out = '';
  let cursor = 0;
  for (const issue of sorted) {
    out += input.slice(cursor, issue.start) + issue.accepted[0];
    cursor = issue.end;
  }
  return out + input.slice(cursor);
}

export function expectedOutputForCase(c: Pick<GrammarGoldCase, 'input' | 'goldIssues'>): string {
  return canonicalExpectedOutput(c.input, c.goldIssues);
}

export function validateGrammarCorpus(value: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!isObject(value)) return { ok: false, errors: ['corpus root must be an object'] };

  if (!isNonEmptyString(value.corpusId)) errors.push('corpusId must be a non-empty string');
  if (!isNonEmptyString(value.version)) errors.push('version must be a non-empty string');
  if (!isNonEmptyString(value.description)) errors.push('description must be a non-empty string');
  if (!CORPUS_STATUSES.includes(value.status as GrammarCorpusStatus)) {
    errors.push(`status must be one of ${CORPUS_STATUSES.join(', ')}`);
  }
  if (value.createdAt !== undefined && typeof value.createdAt !== 'string') {
    errors.push('createdAt must be a string when present');
  }
  if (!Array.isArray(value.cases)) {
    errors.push('cases must be an array');
    return { ok: false, errors };
  }
  if (value.cases.length === 0) errors.push('cases must contain at least one case');

  const seenCaseIds = new Set<string>();

  value.cases.forEach((rawCase: unknown, caseIndex: number) => {
    if (!isObject(rawCase)) {
      errors.push(`case[${caseIndex}] must be an object`);
      return;
    }

    const caseId = isNonEmptyString(rawCase.id) ? rawCase.id : `#${caseIndex}`;
    const caseErrorStart = errors.length;
    if (!isNonEmptyString(rawCase.id)) {
      errors.push(`case[${caseIndex}] missing id`);
    } else if (seenCaseIds.has(caseId)) {
      errors.push(`duplicate case id "${caseId}"`);
    } else {
      seenCaseIds.add(caseId);
    }

    if (!GOLD_SPLITS.includes(rawCase.split as GrammarGoldSplit)) {
      errors.push(`case ${caseId}: split must be one of ${GOLD_SPLITS.join(', ')}`);
    }
    if (!GRAMMAR_STRATA.includes(rawCase.stratum as GrammarStratum)) {
      errors.push(`case ${caseId}: stratum must be one of ${GRAMMAR_STRATA.join(', ')}`);
    }
    if (typeof rawCase.input !== 'string') {
      errors.push(`case ${caseId}: input must be a string`);
      return;
    }
    const input = rawCase.input;

    if (rawCase.source !== undefined && typeof rawCase.source !== 'string') {
      errors.push(`case ${caseId}: source must be a string when present`);
    }
    if (rawCase.notes !== undefined && typeof rawCase.notes !== 'string') {
      errors.push(`case ${caseId}: notes must be a string when present`);
    }
    if (rawCase.tags !== undefined) {
      if (!Array.isArray(rawCase.tags) || rawCase.tags.some((t: unknown) => typeof t !== 'string')) {
        errors.push(`case ${caseId}: tags must be an array of strings when present`);
      }
    }

    const issues = rawCase.goldIssues;
    if (!Array.isArray(issues)) {
      errors.push(`case ${caseId}: goldIssues must be an array`);
      return;
    }

    const seenIssueIds = new Set<string>();
    const validIssues: Array<{ start: number; end: number }> = [];

    issues.forEach((rawIssue: unknown, issueIndex: number) => {
      if (!isObject(rawIssue)) {
        errors.push(`case ${caseId}: goldIssues[${issueIndex}] must be an object`);
        return;
      }
      const label = isNonEmptyString(rawIssue.id) ? rawIssue.id : `goldIssues[${issueIndex}]`;
      if (!isNonEmptyString(rawIssue.id)) {
        errors.push(`case ${caseId}: goldIssues[${issueIndex}] missing id`);
      } else if (seenIssueIds.has(rawIssue.id)) {
        errors.push(`case ${caseId}: duplicate issue id "${rawIssue.id}"`);
      } else {
        seenIssueIds.add(rawIssue.id);
      }

      if (!GRAMMAR_CATEGORIES.includes(rawIssue.category as GrammarCategory)) {
        errors.push(
          `case ${caseId} issue ${label}: category must be one of ${GRAMMAR_CATEGORIES.join(', ')}`
        );
      }
      if (
        rawIssue.severity !== undefined &&
        !ISSUE_SEVERITIES.includes(rawIssue.severity as GrammarIssueSeverity)
      ) {
        errors.push(
          `case ${caseId} issue ${label}: severity must be one of ${ISSUE_SEVERITIES.join(', ')} when present`
        );
      }
      if (rawIssue.note !== undefined && typeof rawIssue.note !== 'string') {
        errors.push(`case ${caseId} issue ${label}: note must be a string when present`);
      }

      const startOk = isOffset(rawIssue.start);
      const endOk = isOffset(rawIssue.end);
      if (!startOk || !endOk) {
        errors.push(`case ${caseId} issue ${label}: start and end must be non-negative integers`);
        return;
      }
      const start = rawIssue.start as number;
      const end = rawIssue.end as number;
      if (start >= end) {
        errors.push(`case ${caseId} issue ${label}: start must be less than end`);
        return;
      }
      if (end > input.length) {
        errors.push(`case ${caseId} issue ${label}: span [${start}, ${end}) exceeds input length ${input.length}`);
        return;
      }
      if (typeof rawIssue.original !== 'string') {
        errors.push(`case ${caseId} issue ${label}: original must be a string`);
        return;
      }
      const original = rawIssue.original;
      if (input.slice(start, end) !== original) {
        errors.push(
          `case ${caseId} issue ${label}: original does not match input slice ` +
            `(expected ${JSON.stringify(input.slice(start, end))}, got ${JSON.stringify(original)})`
        );
      }
      if (!Array.isArray(rawIssue.accepted) || rawIssue.accepted.length === 0) {
        errors.push(`case ${caseId} issue ${label}: accepted must be a non-empty array of strings`);
        return;
      }
      if (rawIssue.accepted.some((a: unknown) => typeof a !== 'string')) {
        errors.push(`case ${caseId} issue ${label}: accepted must contain only strings`);
        return;
      }
      const accepted = rawIssue.accepted as string[];
      if (new Set(accepted).size !== accepted.length) {
        errors.push(`case ${caseId} issue ${label}: accepted contains duplicate alternatives`);
      }
      if (accepted.some((a) => a === original)) {
        errors.push(`case ${caseId} issue ${label}: accepted must not include the unchanged original`);
      }
      validIssues.push({ start, end });
    });

    const sortedIssues = [...validIssues].sort((a, b) => a.start - b.start || a.end - b.end);
    for (let i = 1; i < sortedIssues.length; i++) {
      if (sortedIssues[i].start < sortedIssues[i - 1].end) {
        errors.push(`case ${caseId}: gold issue spans must not overlap`);
        break;
      }
    }

    const mustNotChange = rawCase.mustNotChange;
    const mustNotChangeSpans: Array<{ start: number; end: number }> = [];
    if (mustNotChange !== undefined) {
      if (!Array.isArray(mustNotChange)) {
        errors.push(`case ${caseId}: mustNotChange must be an array when present`);
      } else {
        mustNotChange.forEach((rawSpan: unknown, spanIndex: number) => {
          if (!isObject(rawSpan)) {
            errors.push(`case ${caseId}: mustNotChange[${spanIndex}] must be an object`);
            return;
          }
          const startOk = isOffset(rawSpan.start);
          const endOk = isOffset(rawSpan.end);
          if (!startOk || !endOk) {
            errors.push(
              `case ${caseId}: mustNotChange[${spanIndex}] start and end must be non-negative integers`
            );
            return;
          }
          const start = rawSpan.start as number;
          const end = rawSpan.end as number;
          if (start >= end || end > input.length) {
            errors.push(
              `case ${caseId}: mustNotChange[${spanIndex}] span [${start}, ${end}) is invalid for input length ${input.length}`
            );
            return;
          }
          if (rawSpan.reason !== undefined && typeof rawSpan.reason !== 'string') {
            errors.push(`case ${caseId}: mustNotChange[${spanIndex}].reason must be a string when present`);
          }
          if (validIssues.some((issue) => Math.max(start, issue.start) < Math.min(end, issue.end))) {
            errors.push(`case ${caseId}: mustNotChange[${spanIndex}] overlaps a gold issue span`);
          }
          mustNotChangeSpans.push({ start, end });
        });
      }
    }

    if (rawCase.expectedOutput !== undefined) {
      if (typeof rawCase.expectedOutput !== 'string') {
        errors.push(`case ${caseId}: expectedOutput must be a string when present`);
      } else if (errors.length === caseErrorStart) {
        // Only compare when this case's issues are structurally valid.
        const issuesTyped = issues as unknown as GrammarGoldIssue[];
        const computed = canonicalExpectedOutput(input, issuesTyped);
        if (rawCase.expectedOutput !== computed) {
          errors.push(
            `case ${caseId}: expectedOutput does not match the canonical accepted[0] output ` +
              `(expected ${JSON.stringify(computed)}, got ${JSON.stringify(rawCase.expectedOutput)})`
          );
        }
      }
    }
  });

  return { ok: errors.length === 0, errors };
}

export function parseGrammarCorpus(value: unknown): GrammarGoldCorpus {
  const result = validateGrammarCorpus(value);
  if (!result.ok) throw new GrammarCorpusValidationError(result.errors);
  return value as GrammarGoldCorpus;
}

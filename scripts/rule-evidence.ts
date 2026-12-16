import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildCanonicalRulePack } from '../src/engine/canonicalPack';
import { IdiomOptimaEngine } from '../src/engine/engine';
import { Rule } from '../src/engine/types';
import { replayEditTrace } from '../src/evaluation/ruleScorecard';

/**
 * Per-rule example evidence harness.
 *
 * Every rule in the canonical pack carries a positive and a negative example.
 * Those examples are the smallest reproducible evidence a rule can have, so we
 * run each one through the real engine and verify the rule's *own* edit rather
 * than demanding that the example be isolated from every other rule:
 *
 *  - `pass`: the full engine output equals the expected text;
 *  - `verified-with-other-edits`: the rule's own edit matches the expectation,
 *    but another rule also edited the sentence (example isolation warning);
 *  - `edit-differs`: the rule fired, but its edit does not produce the expected
 *    text (hard failure for a certified rule);
 *  - `no-edit`: the rule produced nothing for its own positive example;
 *  - `false-positive-applied`: the rule rewrote a negative (already correct)
 *    example (hard failure for a certified rule);
 *  - `false-positive-suggested`: the rule offered a change on a correct
 *    sentence but the edit was not auto-applied;
 *  - `advisory`: the expected field is an advisory outcome, not a rewrite.
 */

const root = path.resolve(import.meta.dirname, '..');
const reportPath = path.join(root, 'docs', 'RULE_EVIDENCE.md');

const ADVISORY_EXPECTED =
  /^(Flagged|Escalate|Do not|Suggest|No change|Requires|Manual|Advisory)\b/i;

/** Style, concision, and collocation belong to a different layer; their rules
 * may only ever suggest, never auto-apply. */
const OUT_OF_SCOPE_CATEGORIES = new Set<Rule['category']>(['STYLE', 'CONCISE', 'COLLOC']);

type PositiveStatus =
  | 'pass'
  | 'verified-with-other-edits'
  | 'suggested-only'
  | 'edit-differs'
  | 'no-edit'
  | 'advisory';

type NegativeStatus =
  | 'pass'
  | 'changed-by-other-rule'
  | 'false-positive-suggested'
  | 'false-positive-applied'
  | 'advisory';

interface ExampleResult<Status extends string> {
  input: string;
  expected: string;
  status: Status;
  actual?: string;
  /** True when this rule's own edit was auto-applied to the example. */
  applied?: boolean;
}

interface RuleEvidence {
  ruleId: string;
  category: Rule['category'];
  status: Rule['status'];
  autoApply: boolean;
  positive: Array<ExampleResult<PositiveStatus>>;
  negative: Array<ExampleResult<NegativeStatus>>;
  verdict:
    | 'missing-examples'
    | 'hard-failure'
    | 'advisory-only'
    | 'verified'
    | 'verified-with-warnings';
}

interface Edit {
  start: number;
  end: number;
  replacement: string;
}

function applyEdits(input: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end);
  let output = '';
  let cursor = 0;
  for (const edit of sorted) {
    if (edit.start < cursor || edit.end > input.length) continue;
    output += input.slice(cursor, edit.start) + edit.replacement;
    cursor = edit.end;
  }
  return output + input.slice(cursor);
}

/**
 * All edits this rule would make to the original input, in original
 * coordinates. Applied edits come from replaying the engine trace; suggested
 * candidates are kept when their recorded span still matches the original text
 * (single-pass suggestions), or when their original text occurs exactly once.
 */
function ownEdits(
  result: ReturnType<IdiomOptimaEngine['process']>,
  ruleId: string,
  input: string
): Edit[] {
  const edits: Edit[] = [];
  const seen = new Set<string>();
  const add = (edit: Edit) => {
    const key = `${edit.start}:${edit.end}:${edit.replacement}`;
    if (seen.has(key)) return;
    seen.add(key);
    edits.push(edit);
  };

  const replay = replayEditTrace(input, result.editTrace ?? []);
  for (const edit of replay.edits) {
    if (edit.ruleId !== ruleId) continue;
    add({
      start: edit.originalStart,
      end: edit.originalEnd,
      replacement: edit.replacement,
    });
  }

  for (const candidate of result.candidates) {
    if (candidate.ruleId !== ruleId) continue;
    if (candidate.replacement === candidate.original) continue;
    if (candidate.status === 'auto_applied') continue;
    if (input.slice(candidate.start, candidate.end) === candidate.original) {
      add({
        start: candidate.start,
        end: candidate.end,
        replacement: candidate.replacement,
      });
      continue;
    }
    const first = input.indexOf(candidate.original);
    if (first !== -1 && input.indexOf(candidate.original, first + 1) === -1) {
      add({
        start: first,
        end: first + candidate.original.length,
        replacement: candidate.replacement,
      });
    }
  }

  return edits;
}

function classifyPositive(
  rule: Rule,
  engineResult: ReturnType<IdiomOptimaEngine['process']>,
  input: string,
  expected: string
): ExampleResult<PositiveStatus> {
  if (ADVISORY_EXPECTED.test(expected)) {
    return { input, expected, status: 'advisory', actual: engineResult.outputText };
  }
  const applied = (engineResult.editTrace ?? []).some((trace) => trace.ruleId === rule.id);
  if (engineResult.outputText === expected) {
    return { input, expected, status: 'pass', actual: engineResult.outputText, applied };
  }
  const edits = ownEdits(engineResult, rule.id, input);
  if (edits.length === 0) {
    return { input, expected, status: 'no-edit', actual: engineResult.outputText };
  }
  if (applyEdits(input, edits) === expected) {
    const appliedOwnEdit = (engineResult.editTrace ?? []).some(
      (trace) => trace.ruleId === rule.id
    );
    return {
      input,
      expected,
      status: appliedOwnEdit ? 'verified-with-other-edits' : 'suggested-only',
      actual: engineResult.outputText,
      applied: appliedOwnEdit,
    };
  }
  return { input, expected, status: 'edit-differs', actual: engineResult.outputText };
}

function classifyNegative(
  rule: Rule,
  engineResult: ReturnType<IdiomOptimaEngine['process']>,
  input: string,
  expected: string
): ExampleResult<NegativeStatus> {
  if (ADVISORY_EXPECTED.test(expected)) {
    return { input, expected, status: 'advisory', actual: engineResult.outputText };
  }
  const ownChanging = engineResult.candidates.filter(
    (candidate) =>
      candidate.ruleId === rule.id &&
      candidate.replacement !== candidate.original &&
      candidate.status !== 'conflict_dropped'
  );
  const ownApplied = ownChanging.some((candidate) => candidate.status === 'auto_applied');
  if (ownApplied) {
    return {
      input,
      expected,
      status: 'false-positive-applied',
      actual: engineResult.outputText,
    };
  }
  if (ownChanging.length > 0) {
    return {
      input,
      expected,
      status: 'false-positive-suggested',
      actual: engineResult.outputText,
    };
  }
  if (engineResult.outputText === input) {
    return { input, expected, status: 'pass', actual: engineResult.outputText };
  }
  return {
    input,
    expected,
    status: 'changed-by-other-rule',
    actual: engineResult.outputText,
  };
}

function collectEvidence(rules: Rule[]): RuleEvidence[] {
  const engine = new IdiomOptimaEngine();
  const evidence: RuleEvidence[] = [];

  for (const rule of rules) {
    const positiveExamples = rule.examples?.positive ?? [];
    const negativeExamples = rule.examples?.negative ?? [];
    const positive: Array<ExampleResult<PositiveStatus>> = [];
    const negative: Array<ExampleResult<NegativeStatus>> = [];

    for (const example of positiveExamples) {
      const result = engine.process(example.input, {
        mode: 'autoApply',
        minAutoApplyConfidence: 0.95,
      });
      positive.push(classifyPositive(rule, result, example.input, example.expected));
    }
    for (const example of negativeExamples) {
      const result = engine.process(example.input, {
        mode: 'autoApply',
        minAutoApplyConfidence: 0.95,
      });
      negative.push(classifyNegative(rule, result, example.input, example.expected));
    }

    const certified = rule.status === 'stable' || rule.status === 'candidate';
    const outOfScope = OUT_OF_SCOPE_CATEGORIES.has(rule.category);
    const outOfScopeApplied =
      outOfScope &&
      (positive.some((p) => p.applied) ||
        negative.some((n) => n.status === 'false-positive-applied'));
    const hasHardFailure =
      outOfScopeApplied ||
      positive.some(
        (p) =>
          p.status === 'edit-differs' ||
          p.status === 'no-edit' ||
          (!outOfScope && p.status === 'suggested-only' && certified && rule.autoApply)
      ) ||
      negative.some((n) => n.status === 'false-positive-applied');
    const hasSoftWarning =
      positive.some(
        (p) =>
          p.status === 'verified-with-other-edits' ||
          (p.status === 'suggested-only' && (outOfScope || !(certified && rule.autoApply)))
      ) ||
      negative.some(
        (n) =>
          n.status === 'changed-by-other-rule' || n.status === 'false-positive-suggested'
      );
    const allAdvisory =
      [...positive, ...negative].length > 0 &&
      [...positive, ...negative].every((example) => example.status === 'advisory');

    let verdict: RuleEvidence['verdict'];
    if (positive.length === 0 || negative.length === 0) verdict = 'missing-examples';
    else if (hasHardFailure) verdict = 'hard-failure';
    else if (allAdvisory) verdict = 'advisory-only';
    else if (hasSoftWarning) verdict = 'verified-with-warnings';
    else verdict = 'verified';

    evidence.push({
      ruleId: rule.id,
      category: rule.category,
      status: rule.status ?? 'experimental',
      autoApply: rule.autoApply,
      positive,
      negative,
      verdict,
    });
  }

  return evidence;
}

function isCertified(entry: RuleEvidence): boolean {
  return entry.status === 'stable' || entry.status === 'candidate';
}

function renderReport(evidence: RuleEvidence[]): string {
  const counts = new Map<string, number>();
  for (const entry of evidence) counts.set(entry.verdict, (counts.get(entry.verdict) ?? 0) + 1);
  const certified = evidence.filter(isCertified);
  const certifiedGaps = certified.filter(
    (entry) => entry.verdict === 'hard-failure' || entry.verdict === 'missing-examples'
  );
  const experimentalGaps = evidence.filter(
    (entry) =>
      !isCertified(entry) &&
      (entry.verdict === 'hard-failure' || entry.verdict === 'missing-examples')
  );
  const order: RuleEvidence['verdict'][] = [
    'hard-failure',
    'missing-examples',
    'verified-with-warnings',
    'verified',
    'advisory-only',
  ];

  const lines: string[] = [];
  lines.push('# GrammarDB Rule Evidence');
  lines.push('');
  lines.push('Generated by `npm run rules:evidence`. Do not edit by hand.');
  lines.push('');
  lines.push(
    'Each rule is exercised through the real engine on its own positive and negative examples at `mode=autoApply` and `minAutoApplyConfidence=0.95`. A rule edit is judged on the rule\'s own contribution, so a positive example that another rule also rewrites is a warning (`verified-with-other-edits`), not a failure. Hard failures are a wrong edit, a missing edit on a positive example, or an auto-applied edit on a negative example.'
  );
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Rules evaluated: **${evidence.length}**`);
  lines.push(
    `- Certified rules (\`stable\` or \`candidate\`): **${certified.length}**, with hard failures or missing examples: **${certifiedGaps.length}**`
  );
  lines.push(
    `- Uncertified rules (\`experimental\`): **${evidence.length - certified.length}**, with hard failures or missing examples: **${experimentalGaps.length}**`
  );
  for (const verdict of order) {
    lines.push(`- \`${verdict}\`: **${counts.get(verdict) ?? 0}**`);
  }
  lines.push('');
  if (certifiedGaps.length > 0) {
    lines.push('## Certified rules that must be fixed or demoted');
    lines.push('');
    for (const entry of certifiedGaps) {
      lines.push(`### \`${entry.ruleId}\` (${entry.category}, ${entry.status})`);
      lines.push('');
      for (const example of [...entry.positive, ...entry.negative]) {
        if (example.status === 'pass' || example.status === 'advisory') continue;
        lines.push(`- **${example.status}**`);
        lines.push(`  - input: \`${example.input}\``);
        lines.push(`  - expected: \`${example.expected}\``);
        lines.push(`  - actual: \`${example.actual ?? ''}\``);
      }
      lines.push('');
    }
  }
  lines.push('## All rules');
  lines.push('');
  lines.push('| rule | cat | status | auto | verdict | positive | negative |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const entry of [...evidence].sort((a, b) => a.ruleId.localeCompare(b.ruleId))) {
    const summarize = <Status extends string>(results: Array<ExampleResult<Status>>) => {
      if (results.length === 0) return 'none';
      const tally = new Map<string, number>();
      for (const result of results) {
        tally.set(result.status, (tally.get(result.status) ?? 0) + 1);
      }
      return [...tally.entries()].map(([status, count]) => `${status}×${count}`).join(', ');
    };
    lines.push(
      `| \`${entry.ruleId}\` | ${entry.category} | ${entry.status} | ${entry.autoApply ? 'yes' : 'no'} | ${entry.verdict} | ${summarize(entry.positive)} | ${summarize(entry.negative)} |`
    );
  }
  lines.push('');
  return lines.join('\n');
}

function main(): void {
  const pack = buildCanonicalRulePack();
  const evidence = collectEvidence(pack.rules);
  const report = renderReport(evidence);

  if (process.argv.includes('--check')) {
    const existing = existsSync(reportPath) ? readFileSync(reportPath, 'utf8') : null;
    if (existing?.replace(/\r\n/g, '\n') !== report) {
      console.error('Rule evidence report is stale. Run `npm run rules:evidence`.');
      process.exit(1);
    }
    console.log('Rule evidence report is up to date.');
    return;
  }

  mkdirSync(path.dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, report, 'utf8');

  const jsonFlag = process.argv.indexOf('--json');
  if (jsonFlag !== -1 && process.argv[jsonFlag + 1]) {
    const target = path.resolve(process.cwd(), process.argv[jsonFlag + 1]);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify({ packId: pack.packId, rules: evidence }, null, 2));
  }

  const certifiedGaps = evidence.filter(
    (entry) =>
      isCertified(entry) &&
      (entry.verdict === 'hard-failure' || entry.verdict === 'missing-examples')
  );

  console.log('Rule evidence report written.');
  console.log(`  rules:                  ${evidence.length}`);
  console.log(`  certified gaps:         ${certifiedGaps.length}`);
  console.log(
    `  experimental gaps:      ${
      evidence.filter(
        (entry) =>
          !isCertified(entry) &&
          (entry.verdict === 'hard-failure' || entry.verdict === 'missing-examples')
      ).length
    }`
  );
  console.log(`  written:                ${path.relative(root, reportPath)}`);
  for (const entry of certifiedGaps) {
    console.log(`  - ${entry.ruleId}: ${entry.verdict}`);
  }

  if (process.argv.includes('--gate') && certifiedGaps.length > 0) {
    console.error('Rule evidence gate failed for certified rules.');
    process.exit(1);
  }
}

main();

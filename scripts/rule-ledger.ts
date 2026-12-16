import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildCanonicalRulePack } from '../src/engine/canonicalPack';
import { promotionFor } from '../src/engine/ruleLifecycle';
import { COMPREHENSIVE_RULES } from '../src/engine/rules';
import { CONDITIONAL_RULES } from '../src/engine/conditionals';
import { BROAD_COVERAGE_RULES } from '../src/engine/broadCoverageRules';
import { Rule } from '../src/engine/types';

const root = path.resolve(import.meta.dirname, '..');
const ledgerPath = path.join(root, 'docs', 'RULE_LEDGER.md');
const canonicalPath = path.join(root, 'src', 'rules', 'grammar_rules.canonical.json');
const legacyPath = path.join(root, 'grammar_rules.json');
const suitePath = path.join(root, 'grammar_test_suite.json');
const pilotReportPath = path.join(root, 'reports', 'grammar-pilot-v1-lifecycle-095.json');

const SOURCES = [
  { name: 'rules.ts', rules: COMPREHENSIVE_RULES },
  { name: 'conditionals.ts', rules: CONDITIONAL_RULES },
  { name: 'broadCoverageRules.ts', rules: BROAD_COVERAGE_RULES },
];

interface SuiteCase {
  id: string;
  ruleId: string;
  input: string;
  expected: string;
}

interface PilotEntry {
  ruleId: string;
  fixed: number;
  incorrect: number;
  introduced: number;
  precision: number | null;
}

function readJson<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = key(item);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

function main(): void {
  const pack = buildCanonicalRulePack();
  const rules = pack.rules;
  const canonical = readJson<{ packVersion: string; rules: Rule[] }>(canonicalPath);
  const legacy = readJson<{ schemaVersion: string; rules: Rule[] }>(legacyPath);
  const suite = readJson<{ suiteName: string; cases: SuiteCase[] }>(suitePath);
  const pilot = readJson<{ perRule?: PilotEntry[] }>(pilotReportPath);

  const canonicalIds = new Set(rules.map((rule) => rule.id));
  const sourceOf = new Map<string, string>();
  const authoritativeSourceRule = new Map<string, Rule>();
  const shadowed: Array<{ id: string; authoritative: string; shadowed: string }> = [];
  const derived: Array<{ id: string; source: string; reexports: string }> = [];
  for (const source of SOURCES) {
    for (const rule of source.rules) {
      const owner = sourceOf.get(rule.id);
      if (!owner) {
        sourceOf.set(rule.id, source.name);
        authoritativeSourceRule.set(rule.id, rule);
      } else if (authoritativeSourceRule.get(rule.id) === rule) {
        // The module re-exports the authoritative definitions (same object
        // reference), which is a derived view rather than a duplicate source.
        derived.push({ id: rule.id, source: source.name, reexports: owner });
      } else {
        shadowed.push({ id: rule.id, authoritative: owner, shadowed: source.name });
      }
    }
  }

  // Legacy suite ids that were renamed during consolidation. `null` means the
  // case is backlog or a meta check with no canonical rule id yet.
  const LEGACY_SUITE_ALIASES: Record<string, string | null> = {
    'AGR-SV-001': 'AGR-SV-LOCAL-001',
    'AGR-SV-002': 'AGR-SV-LOCAL-002',
    'ART-COUNT-001': null,
    'PREP-COMP-001': 'PREP-DEPEND-OF-001',
    any: null,
  };

  const statusCounts = countBy(rules, (rule) => rule.status ?? 'none');
  const categoryCounts = countBy(rules, (rule) => rule.category);
  const suiteCounts = new Map<string, number>();
  for (const testCase of suite?.cases ?? []) {
    const mapped =
      testCase.ruleId in LEGACY_SUITE_ALIASES ? LEGACY_SUITE_ALIASES[testCase.ruleId] : testCase.ruleId;
    if (!mapped) continue;
    suiteCounts.set(mapped, (suiteCounts.get(mapped) ?? 0) + 1);
  }
  const rawSuiteIds = [...new Set((suite?.cases ?? []).map((c) => c.ruleId))];
  const suiteAliasesUsed = rawSuiteIds.filter(
    (id) => id in LEGACY_SUITE_ALIASES && LEGACY_SUITE_ALIASES[id] !== null
  );
  const suiteBacklog = rawSuiteIds.filter(
    (id) => id in LEGACY_SUITE_ALIASES && LEGACY_SUITE_ALIASES[id] === null
  );
  const staleSuiteIds = rawSuiteIds.filter(
    (id) => !canonicalIds.has(id) && !(id in LEGACY_SUITE_ALIASES)
  );
  const pilotByRule = new Map((pilot?.perRule ?? []).map((entry) => [entry.ruleId, entry]));

  const canonicalDrift: string[] = [];
  if (!canonical) {
    canonicalDrift.push('canonical JSON is missing');
  } else {
    if (canonical.packVersion !== pack.packVersion) {
      canonicalDrift.push(`packVersion ${canonical.packVersion} != ${pack.packVersion}`);
    }
    const fileIds = new Set(canonical.rules.map((rule) => rule.id));
    for (const id of canonicalIds) if (!fileIds.has(id)) canonicalDrift.push(`missing ${id}`);
    for (const id of fileIds) if (!canonicalIds.has(id)) canonicalDrift.push(`extra ${id}`);
    const fileById = new Map(canonical.rules.map((rule) => [rule.id, rule]));
    for (const rule of rules) {
      const fileRule = fileById.get(rule.id);
      if (fileRule && fileRule.status !== rule.status) {
        canonicalDrift.push(`${rule.id} status ${fileRule.status} != ${rule.status}`);
      }
    }
  }

  const legacyRules = legacy?.rules ?? [];
  const legacyMissing = legacyRules.filter((rule) => !canonicalIds.has(rule.id));
  const legacyCategoryChanges = legacyRules
    .map((rule) => ({ rule, canonical: rules.find((r) => r.id === rule.id) }))
    .filter((entry) => entry.canonical && entry.canonical.category !== entry.rule.category);

  const noExamples = rules.filter(
    (rule) => (rule.examples?.positive?.length ?? 0) === 0 || (rule.examples?.negative?.length ?? 0) === 0
  );
  const noSuite = rules.filter((rule) => !suiteCounts.has(rule.id));
  const experimentalAutoApply = rules.filter(
    (rule) => rule.status === 'experimental' && rule.autoApply
  );
  const candidateRules = rules.filter((rule) => rule.status === 'candidate');

  const lines: string[] = [];
  lines.push('# GrammarDB Rule Ledger');
  lines.push('');
  lines.push('Generated by `npm run rules:ledger`. Do not edit by hand.');
  lines.push('');
  lines.push('## Pack');
  lines.push('');
  lines.push(`- Pack: \`${pack.packId}@${pack.packVersion}\``);
  lines.push(`- Engine: \`${pack.generatedFrom}\``);
  lines.push(`- Rules: **${rules.length}**`);
  lines.push(
    `- Lifecycle: ${[...statusCounts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([status, count]) => `${status} ${count}`)
      .join(' · ')}`
  );
  lines.push(
    `- Auto-apply gate: \`stable\` or evidence-backed \`candidate\`, plus positive and negative examples, a grammar-only category, and the caller confidence threshold.`
  );
  lines.push(
    `- Categories: ${[...categoryCounts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, count]) => `${category} ${count}`)
      .join(' · ')}`
  );
  lines.push('');
  lines.push('## Source reconciliation');
  lines.push('');
  lines.push('| module | authored | authoritative | re-exported | conflicting |');
  lines.push('| --- | ---: | ---: | ---: | ---: |');
  for (const source of SOURCES) {
    const authored = source.rules.length;
    const authoritative = source.rules.filter((rule) => sourceOf.get(rule.id) === source.name).length;
    const reexported = derived.filter((entry) => entry.source === source.name).length;
    const conflicting = shadowed.filter((entry) => entry.shadowed === source.name).length;
    lines.push(`| ${source.name} | ${authored} | ${authoritative} | ${reexported} | ${conflicting} |`);
  }
  lines.push('');
  if (shadowed.length === 0) {
    lines.push('No conflicting cross-module rule definitions.');
  } else {
    lines.push(
      `Cross-module conflicting duplicate ids: **${shadowed.length}**. The first module in merge order wins; later definitions are inert metadata.`
    );
    lines.push('');
    lines.push('| rule id | authoritative | shadowed |');
    lines.push('| --- | --- | --- |');
    for (const entry of shadowed.sort((a, b) => a.id.localeCompare(b.id))) {
      lines.push(`| ${entry.id} | ${entry.authoritative} | ${entry.shadowed} |`);
    }
  }
  if (derived.length > 0) {
    lines.push('');
    lines.push(
      `Derived re-exports (same definition object, not a second source): ${derived
        .map((entry) => `${entry.source} ← ${entry.reexports}`)
        .filter((value, index, all) => all.indexOf(value) === index)
        .join(', ')}.`
    );
  }
  lines.push('');
  lines.push('### Canonical JSON');
  lines.push('');
  if (canonicalDrift.length === 0) {
    lines.push('`src/rules/grammar_rules.canonical.json` matches the authoring source.');
  } else {
    lines.push('Drift detected:');
    for (const drift of canonicalDrift) lines.push(`- ${drift}`);
  }
  lines.push('');
  lines.push('### Legacy `grammar_rules.json`');
  lines.push('');
  lines.push(
    `The root legacy file contains **${legacyRules.length}** rules (schema ${legacy?.schemaVersion ?? 'unknown'}). It is not loaded by the engine; the canonical pack is authoritative.`
  );
  if (legacyMissing.length > 0) {
    lines.push('');
    lines.push(
      `Legacy ids absent from the canonical pack (${legacyMissing.length}): ${legacyMissing
        .map((rule) => `\`${rule.id}\``)
        .join(', ')}.`
    );
  }
  if (legacyCategoryChanges.length > 0) {
    lines.push('');
    lines.push('Legacy ids whose category changed in the canonical pack:');
    for (const entry of legacyCategoryChanges) {
      lines.push(`- \`${entry.rule.id}\`: ${entry.rule.category} → ${entry.canonical!.category}`);
    }
  }
  lines.push('');
  lines.push('### Official suite');
  lines.push('');
  lines.push(
    `\`${suite?.suiteName ?? 'grammar_test_suite.json'}\` has **${suite?.cases.length ?? 0}** cases covering **${suiteCounts.size}** rule ids.`
  );
  if (suiteAliasesUsed.length > 0) {
    lines.push('');
    lines.push(
      `Legacy suite ids renamed to canonical ids: ${suiteAliasesUsed
        .map((id) => `\`${id}\` → \`${LEGACY_SUITE_ALIASES[id]}\``)
        .join(', ')}.`
    );
  }
  if (suiteBacklog.length > 0) {
    lines.push('');
    lines.push(
      `Legacy suite ids with no canonical rule id (backlog or meta: ${suiteBacklog
        .map((id) => `\`${id}\``)
        .join(', ')}).`
    );
  }
  if (staleSuiteIds.length > 0) {
    lines.push('');
    lines.push(
      `Suite rule ids absent from the canonical pack (${staleSuiteIds.length}): ${staleSuiteIds
        .map((id) => `\`${id}\``)
        .join(', ')}. These cases cannot be attributed until the suite is migrated.`
    );
  }
  lines.push('');
  lines.push('## Coverage');
  lines.push('');
  lines.push(
    'Per-rule example evidence lives in [`docs/RULE_EVIDENCE.md`](./RULE_EVIDENCE.md) (`npm run rules:evidence`).'
  );
  lines.push(`- Rules without an official suite case: **${noSuite.length}** / ${rules.length}`);
  lines.push(`- Rules missing positive or negative examples: **${noExamples.length}**`);
  lines.push(
    `- Experimental rules still flagged \`autoApply\` (gated to suggestions): **${experimentalAutoApply.length}**`
  );
  lines.push(`- Evidence-backed candidate rules: **${candidateRules.length}**`);
  if (noExamples.length > 0) {
    lines.push('');
    lines.push('Rules missing examples:');
    for (const rule of noExamples) {
      lines.push(`- \`${rule.id}\` (${rule.category}, ${rule.status})`);
    }
  }
  lines.push('');
  lines.push('## Rules');
  lines.push('');
  lines.push(
    '| rule | cat | status | auto | tier | match | examples +/- | suite | promotion | pilot P/f/i/x |'
  );
  lines.push('| --- | --- | --- | --- | --- | --- | ---: | ---: | --- | --- |');
  const sorted = [...rules].sort(
    (a, b) => (a.category + a.id).localeCompare(b.category + b.id)
  );
  for (const rule of sorted) {
    const promotion = promotionFor(rule.id);
    const promotionLabel = promotion
      ? promotion.evidence.kind === 'pilot-corpus'
        ? 'pilot-corpus'
        : `regression:${promotion.evidence.case}`
      : '';
    const pilotEntry = pilotByRule.get(rule.id);
    const pilotLabel = pilotEntry
      ? `${pilotEntry.precision === null ? 'n/a' : pilotEntry.precision.toFixed(2)}/${pilotEntry.fixed}/${pilotEntry.incorrect}/${pilotEntry.introduced}`
      : '';
    lines.push(
      `| \`${rule.id}\` | ${rule.category} | ${rule.status} | ${rule.autoApply ? 'yes' : 'no'} | ${rule.tier ?? ''} | ${rule.match.type} | ${rule.examples?.positive?.length ?? 0}/${rule.examples?.negative?.length ?? 0} | ${suiteCounts.get(rule.id) ?? 0} | ${escapeCell(promotionLabel)} | ${pilotLabel} |`
    );
  }
  lines.push('');

  const markdown = lines.join('\n');
  if (process.argv.includes('--check')) {
    if (!existsSync(ledgerPath)) {
      console.error('Ledger is missing. Run `npm run rules:ledger`.');
      process.exit(1);
    }
    const existing = readFileSync(ledgerPath, 'utf8').replace(/\r\n/g, '\n');
    if (existing !== markdown) {
      console.error('Ledger is stale. Run `npm run rules:ledger`.');
      process.exit(1);
    }
    console.log('Rule ledger is up to date.');
    return;
  }

  writeFileSync(ledgerPath, markdown, 'utf8');
  console.log('Rule ledger written.');
  console.log(`  rules:            ${rules.length}`);
  console.log(`  shadowed ids:     ${shadowed.length}`);
  console.log(`  canonical drift:  ${canonicalDrift.length}`);
  console.log(`  stale suite ids:  ${staleSuiteIds.length}`);
  console.log(`  no suite case:    ${noSuite.length}`);
  console.log(`  missing examples: ${noExamples.length}`);
  console.log(`  experimental auto:${experimentalAutoApply.length}`);
  console.log(`  candidate:        ${candidateRules.length}`);
  console.log(`  written:          ${path.relative(root, ledgerPath)}`);
}

main();

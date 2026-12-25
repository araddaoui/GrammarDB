import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { IdiomOptimaEngine } from '../src/engine/engine';
import { EngineMode } from '../src/engine/types';
import {
  GrammarCorpusValidationError,
  parseGrammarCorpus,
} from '../src/evaluation/corpus';
import { runGrammarEvaluation } from '../src/evaluation/runner';
import { evaluateRuleGate } from '../src/evaluation/gate';
import {
  GrammarEvaluationReport,
  GrammarGoldCorpus,
  GrammarGoldSplit,
  GrammarSegmentMetrics,
} from '../src/evaluation/types';

const root = path.resolve(import.meta.dirname, '..');
const defaultCorpusPath = path.join(root, 'evaluation', 'corpora', 'grammar-pilot.v1.json');

interface CliOptions {
  corpusPath: string;
  split: 'all' | GrammarGoldSplit;
  mode: EngineMode;
  minAutoApplyConfidence?: number;
  jsonPath?: string;
  gate: boolean;
  minResolution?: number;
  checkFixedPoint: boolean;
}

function usage(): void {
  console.log(
    [
      'Usage: npm run eval:grammar -- [options]',
      '',
      'Options:',
      '  --corpus <path>          Gold corpus JSON (default: evaluation/corpora/grammar-pilot.v1.json)',
      '  --split <all|dev|holdout> Restrict evaluation to a corpus split (default: all)',
      '  --mode <autoApply|suggest|shadow> Engine mode (default: autoApply)',
      '  --min-confidence <0..1>  Override minAutoApplyConfidence (default: engine default, currently 0.95)',
      '  --json <path>            Write the full JSON report to this path',
      '  --gate                   Exit non-zero on any per-rule incorrect/introduced edit,',
      '                           low certified-rule precision, clean-control change, or',
      '                           must-not-change violation',
      '  --min-resolution <0..1>  Also fail the gate below this deterministic resolution',
      '  --check-fixed-point      Also fail the gate if any case changes on re-application',
      '  --help                   Show this help',
    ].join('\n')
  );
}

function parseCli(argv: string[]): CliOptions {
  const options: CliOptions = {
    corpusPath: defaultCorpusPath,
    split: 'all',
    mode: 'autoApply',
    gate: false,
    checkFixedPoint: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = (): string => {
      const value = argv[++i];
      if (value === undefined) throw new Error(`Missing value for ${arg}`);
      return value;
    };
    if (arg === '--help' || arg === '-h') {
      usage();
      process.exit(0);
    } else if (arg === '--corpus') {
      options.corpusPath = path.resolve(process.cwd(), next());
    } else if (arg === '--split') {
      const value = next();
      if (value !== 'all' && value !== 'dev' && value !== 'holdout') {
        throw new Error(`--split must be all, dev, or holdout (got "${value}")`);
      }
      options.split = value;
    } else if (arg === '--mode') {
      const value = next();
      if (value !== 'autoApply' && value !== 'suggest' && value !== 'shadow') {
        throw new Error(`--mode must be autoApply, suggest, or shadow (got "${value}")`);
      }
      options.mode = value;
    } else if (arg === '--min-confidence') {
      const value = Number(next());
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        throw new Error('--min-confidence must be a number between 0 and 1');
      }
      options.minAutoApplyConfidence = value;
    } else if (arg === '--json') {
      options.jsonPath = path.resolve(process.cwd(), next());
    } else if (arg === '--gate') {
      options.gate = true;
    } else if (arg === '--min-resolution') {
      const value = Number(next());
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        throw new Error('--min-resolution must be a number between 0 and 1');
      }
      options.minResolution = value;
    } else if (arg === '--check-fixed-point') {
      options.checkFixedPoint = true;
    } else {
      throw new Error(`Unknown option "${arg}"`);
    }
  }

  return options;
}

function pct(n: number | null): string {
  return n === null ? 'n/a' : `${(n * 100).toFixed(1)}%`;
}

function num(n: number | null): string {
  return n === null ? 'n/a' : String(n);
}

function printSegmentTable(title: string, segments: GrammarSegmentMetrics[]): void {
  console.log(title);
  console.log(
    '    key         docs  targetDocs  issues  fixed  unfix  incorr  intro  residual  gross   burden  P       cleanChg  noResidual'
  );
  for (const s of segments) {
    console.log(
      '    ' +
        s.key.padEnd(10) +
        '  ' +
        String(s.documents).padStart(4) +
        '  ' +
        String(s.targetDocuments).padStart(10) +
        '  ' +
        String(s.targetIssues).padStart(6) +
        '  ' +
        String(s.fixedIssues).padStart(5) +
        '  ' +
        String(s.unfixedIssues).padStart(5) +
        '  ' +
        String(s.incorrectIssues).padStart(6) +
        '  ' +
        String(s.introducedEdits).padStart(5) +
        '  ' +
        String(s.residualErrors).padStart(8) +
        '  ' +
        pct(s.grossDeterministicResolution).padStart(6) +
        '  ' +
        pct(s.residualErrorBurden).padStart(6) +
        '  ' +
        pct(s.autoApplyPrecision).padStart(6) +
        '  ' +
        pct(s.cleanControlChangeRate).padStart(8) +
        '  ' +
        pct(s.documentNoResidualRate).padStart(10)
    );
  }
}

function printReport(report: GrammarEvaluationReport): void {
  const m = report.metrics;
  console.log(`Corpus: ${report.corpusId}@${report.corpusVersion} (${report.corpusStatus})`);
  console.log(
    `Config: mode=${report.config.mode} minConf=${report.config.minAutoApplyConfidence} ` +
      `L1=${report.config.enableL1Support ? 'on' : 'off'} protectQuotes=${report.config.protectQuotes ? 'on' : 'off'} ` +
      `maxPasses=${report.config.maxPasses} | engine=${report.engineVersion}`
  );
  console.log(
    `Documents: ${m.documents} (target=${m.targetDocuments}, controls=${m.controlDocuments}, ` +
      `changedControls=${m.controlDocumentsChanged}, protectedControls=${m.protectedControls}/${m.protectedControlsChanged} changed)`
  );
  console.log(
    `Target issues: ${m.targetIssues} | fixed=${m.fixedIssues} unfixed=${m.unfixedIssues} ` +
      `incorrect=${m.incorrectIssues} introduced=${m.introducedEdits} residual=${m.residualErrors}`
  );
  console.log(
    `Gross deterministic resolution : ${pct(m.grossDeterministicResolution)}  (fixed / target issues)`
  );
  console.log(
    `Residual error burden          : ${pct(m.residualErrorBurden)}  ((unfixed + incorrect + introduced) / target issues)`
  );
  console.log(`Net error reduction            : ${pct(m.netErrorReduction)}`);
  console.log(`Auto-apply precision           : ${pct(m.autoApplyPrecision)}`);
  console.log(`Introduced edit rate           : ${pct(m.introducedEditRate)}`);
  console.log(
    `Clean-control change rate      : ${pct(m.cleanControlChangeRate)}  ` +
      `(stability ${pct(m.cleanControlStability)})`
  );
  console.log(
    `Document no-residual rate      : ${pct(m.documentNoResidualRate)}  ` +
      `(review-needed ${pct(m.documentsNeedingReviewRate)}; target-only ${pct(m.targetDocumentNoResidualRate)})`
  );
  console.log(
    `Must-not-change violations     : ${m.mustNotChangeViolations} | exact canonical output: ${pct(m.outputExactRate)}`
  );
  console.log(
    `Engine diagnostics             : avg applied candidates=${m.averageAppliedCandidates}, ` +
      `avg time=${m.averageProcessingTimeMs}ms, eval duration=${report.durationMs}ms`
  );
  console.log('');
  printSegmentTable('By split:', report.perSplit);
  console.log('');
  printSegmentTable('By stratum:', report.perStratum);
  console.log('');
  console.log('By category:');
  console.log('    category  total  fixed  unfixed  incorrect  gross');
  for (const c of report.perCategory) {
    console.log(
      '    ' +
        c.category.padEnd(8) +
        '  ' +
        String(c.total).padStart(5) +
        '  ' +
        String(c.fixed).padStart(5) +
        '  ' +
        String(c.unfixed).padStart(7) +
        '  ' +
        String(c.incorrect).padStart(9) +
        '  ' +
        pct(c.grossDeterministicResolution).padStart(6)
    );
  }

  console.log('');
  console.log('Per-rule scorecard (rules with applied edits, lowest precision first):');
  console.log('    rule                                cat    status        applied  opp  fixed  incorr  intro  precision');
  for (const r of report.perRule.slice(0, 20)) {
    console.log(
      '    ' +
        r.ruleId.padEnd(34) +
        '  ' +
        (r.category ?? '-').padEnd(5) +
        '  ' +
        (r.status ?? '-').padEnd(12) +
        '  ' +
        String(r.appliedEdits).padStart(7) +
        '  ' +
        String(r.opportunities).padStart(3) +
        '  ' +
        String(r.fixed).padStart(5) +
        '  ' +
        String(r.incorrect).padStart(6) +
        '  ' +
        String(r.introduced).padStart(5) +
        '  ' +
        pct(r.precision).padStart(9)
    );
  }
  if (report.perRule.length === 0) console.log('    (no applied edits)');

  const needingWork = report.outcomes.filter(
    (o) => o.residualErrors > 0 || o.mustNotChangeViolations.length > 0
  );
  console.log('');
  console.log(
    `Cases with residual errors or violations: ${needingWork.length}/${report.outcomes.length}`
  );
  for (const outcome of needingWork.slice(0, 15)) {
    const badIssues = outcome.issues
      .filter((i) => i.status !== 'fixed')
      .map((i) => `${i.issueId}:${i.status}`)
      .join(',');
    const rules = outcome.engine.appliedRuleIds.join(',');
    console.log(
      `  - ${outcome.caseId} [${outcome.split}/${outcome.stratum}] residual=${outcome.residualErrors}` +
        ` issues=[${badIssues}] introduced=${outcome.introducedEdits.length}` +
        (outcome.mustNotChangeViolations.length
          ? ` mustNotChange=${outcome.mustNotChangeViolations.length}`
          : '') +
        (rules ? ` rules=[${rules}]` : '')
    );
  }
  if (needingWork.length > 15) {
    console.log(`  ... and ${needingWork.length - 15} more (see JSON report)`);
  }
}

function main(): void {
  let cli: CliOptions;
  try {
    cli = parseCli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    usage();
    process.exit(2);
  }

  let corpus: GrammarGoldCorpus;
  try {
    const raw = JSON.parse(readFileSync(cli.corpusPath, 'utf8')) as unknown;
    corpus = parseGrammarCorpus(raw);
  } catch (error) {
    if (error instanceof GrammarCorpusValidationError) {
      console.error(error.message);
    } else {
      console.error(`Failed to read corpus: ${error instanceof Error ? error.message : String(error)}`);
    }
    process.exit(1);
  }

  if (cli.split !== 'all') {
    const cases = corpus.cases.filter((c) => c.split === cli.split);
    if (cases.length === 0) {
      console.error(`Corpus has no cases in split "${cli.split}".`);
      process.exit(1);
    }
    corpus = { ...corpus, cases };
  }

  const engine = new IdiomOptimaEngine();
  const status = engine.getSchemaStatus();
  if (!status.isValid) {
    console.error('Engine schema invalid:', status.errors);
    process.exit(1);
  }

  const report = runGrammarEvaluation(engine, corpus, {
    mode: cli.mode,
    minAutoApplyConfidence: cli.minAutoApplyConfidence,
  });

  printReport(report);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath =
    cli.jsonPath ?? path.join(root, 'reports', `grammar-eval-${stamp}.json`);
  mkdirSync(path.dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('');
  console.log(`Report written: ${path.relative(root, reportPath)}`);

  if (cli.gate) {
    const gate = evaluateRuleGate(report, {
      minResolution: cli.minResolution,
      requireFixedPoint: cli.checkFixedPoint,
    });
    if (!gate.ok) {
      console.error('');
      console.error('Grammar gate failed:');
      for (const violation of gate.violations) {
        console.error(`  - [${violation.kind}] ${violation.detail}`);
      }
      process.exit(1);
    }
    console.log('');
    console.log('Grammar gate passed: no rule-level regressions on the gold corpus.');
  }
}

main();

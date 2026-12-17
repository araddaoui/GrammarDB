import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { parseGrammarCorpus } from '../../evaluation/corpus';
import { runGrammarEvaluation } from '../../evaluation/runner';
import { GrammarGoldCorpus } from '../../evaluation/types';

const corpusPath = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'evaluation',
  'corpora',
  'grammar-adversarial.v1.json'
);

function loadCorpus(): GrammarGoldCorpus {
  return parseGrammarCorpus(JSON.parse(readFileSync(corpusPath, 'utf8')));
}

test('grammar adversarial corpus resolves every gold issue with no regressions', () => {
  const corpus = loadCorpus();
  const engine = new IdiomOptimaEngine();
  const report = runGrammarEvaluation(engine, corpus, {
    mode: 'autoApply',
    minAutoApplyConfidence: 0.95,
    protectQuotes: true,
    maxPasses: 3,
  });

  const failures: string[] = [];
  for (const outcome of report.outcomes) {
    const problems: string[] = [];
    for (const issue of outcome.issues) {
      if (issue.status !== 'fixed') {
        problems.push(
          `${issue.issueId} ${issue.status}: ${JSON.stringify(issue.original)} -> ` +
            `actual ${JSON.stringify(issue.actualReplacement)}; accepted ${JSON.stringify(issue.accepted)}`
        );
      }
    }
    for (const edit of outcome.introducedEdits) {
      problems.push(`introduced edit ${JSON.stringify(edit)}`);
    }
    for (const violation of outcome.mustNotChangeViolations) {
      problems.push(`must-not-change violation ${JSON.stringify(violation)}`);
    }
    if (outcome.actualOutput !== outcome.expectedOutput) {
      problems.push(
        `output differs:\n      actual   ${JSON.stringify(outcome.actualOutput)}\n      expected ${JSON.stringify(outcome.expectedOutput)}`
      );
    }
    if (problems.length > 0) {
      failures.push(
        `${outcome.caseId} (rules: ${outcome.engine.appliedRuleIds.join(', ') || 'none'}):\n    - ` +
          problems.join('\n    - ')
      );
    }
  }

  assert.deepEqual(
    failures,
    [],
    `${failures.length}/${report.outcomes.length} adversarial cases failed:\n${failures.join('\n')}`
  );
  assert.equal(report.metrics.targetIssues, corpus.cases.reduce((n, c) => n + c.goldIssues.length, 0));
  assert.equal(report.metrics.fixedIssues, report.metrics.targetIssues);
  assert.equal(report.metrics.unfixedIssues, 0);
  assert.equal(report.metrics.incorrectIssues, 0);
  assert.equal(report.metrics.introducedEdits, 0);
  assert.equal(report.metrics.mustNotChangeViolations, 0);
  assert.equal(report.metrics.residualErrors, 0);
  assert.equal(report.metrics.outputExactRate, 1);
  assert.equal(report.metrics.autoApplyPrecision, 1);

  // Fixed point: every canonical expected output is already clean.
  for (const c of corpus.cases) {
    const output = c.expectedOutput ?? c.input;
    const again = engine.process(output, {
      mode: 'autoApply',
      minAutoApplyConfidence: 0.95,
      protectQuotes: true,
      maxPasses: 3,
    });
    assert.equal(again.outputText, output, `expected output is not a fixed point for ${c.id}`);
  }
});

test('grammar adversarial restraint traps stay untouched', () => {
  const engine = new IdiomOptimaEngine();
  const config = {
    mode: 'autoApply' as const,
    minAutoApplyConfidence: 0.95,
    protectQuotes: true,
    maxPasses: 3,
  };
  const traps: Array<[string, string]> = [
    // "data" accepts both singular and plural agreement; neither is rewritten.
    ['The data suggests that the method works.', 'The data suggests that the method works.'],
    ['The data suggest that the method works.', 'The data suggest that the method works.'],
    // Object relative "whom" is correct.
    ['The candidate whom everyone respects withdrew.', 'The candidate whom everyone respects withdrew.'],
    // Mandative subjunctive base verb is correct.
    ['The chair required that every applicant submit a form.', 'The chair required that every applicant submit a form.'],
    // Hyphenated possessive is correct.
    ["My sister-in-law's house is the biggest.", "My sister-in-law's house is the biggest."],
    // Coordinated infinitive "answer" is not a finite agreement verb.
    [
      'The participants were asked to read the text, answer the questions, and then write a summary.',
      'The participants were asked to read the text, answer the questions, and then write a summary.',
    ],
    // "weather" as a noun and "whether" as a connector are both respected.
    ['The forecast promised clear weather tomorrow.', 'The forecast promised clear weather tomorrow.'],
    ['It is not clear whether the meeting will happen.', 'It is not clear whether the meeting will happen.'],
    // Contraction "who's" before a verb and possessive "whose" before a noun.
    ["Who's coming to the meeting?", "Who's coming to the meeting?"],
    ['The author whose research was cited spoke first.', 'The author whose research was cited spoke first.'],
    // Quoted material is protected.
    ['She said, "These results is always wrong."', 'She said, "These results is always wrong."'],
    // "It's" contraction + "its" possessive already correct.
    ["It's important to review its purpose.", "It's important to review its purpose."],
  ];
  for (const [input, expected] of traps) {
    assert.equal(engine.process(input, config).outputText, expected, input);
  }
});

test('grammar adversarial correction families are idempotent end to end', () => {
  const engine = new IdiomOptimaEngine();
  const config = {
    mode: 'autoApply' as const,
    minAutoApplyConfidence: 0.95,
    protectQuotes: true,
    maxPasses: 3,
  };
  const cases: Array<[string, string]> = [
    ['We will wait until it will finish.', 'We will wait until it finishes.'],
    ['The team met and then begun the review.', 'The team met and then began the review.'],
    ['They reviewed the documents their selfs.', 'They reviewed the documents themselves.'],
    ['The team did not had enough time.', 'The team did not have enough time.'],
    ['The delay made everyone frustrating.', 'The delay made everyone frustrated.'],
    ['The light makes me feel happily.', 'The light makes me feel happy.'],
    ['The author, who\'s research was cited, spoke first.', 'The author, whose research was cited, spoke first.'],
    ['It is not clear weather the meeting will happen.', 'It is not clear whether the meeting will happen.'],
    ['The new policy effects every employee.', 'The new policy affects every employee.'],
    ['Her garden is smaller than our.', 'Her garden is smaller than ours.'],
    ['The teacher asked them to read the text careful.', 'The teacher asked them to read the text carefully.'],
    ['The sample was small, however the results were clear.', 'The sample was small; however, the results were clear.'],
    ['The doctor advised she to rest.', 'The doctor advised her to rest.'],
    ['The report was written by she and I.', 'The report was written by her and me.'],
    ['Its important that every applicant submit there applications before Friday.', "It's important that every applicant submit their applications before Friday."],
  ];
  for (const [input, expected] of cases) {
    const first = engine.process(input, config).outputText;
    assert.equal(first, expected, input);
    assert.equal(engine.process(first, config).outputText, first, `not a fixed point: ${input}`);
  }
});

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { applyHunks, computeTextHunks } from '../diff';
import {
  scoreGrammarOutput,
  summarizeGrammarCategories,
  summarizeGrammarOutcomes,
} from '../scorer';
import {
  GrammarCaseOutcome,
  GrammarCategory,
  GrammarGoldCase,
  GrammarGoldIssue,
  GrammarStratum,
} from '../types';

function issue(
  input: string,
  original: string,
  accepted: string[],
  category: GrammarCategory,
  options: { occurrence?: number; id?: string; fromIndex?: number } = {}
): GrammarGoldIssue {
  const occurrence = options.occurrence ?? 0;
  let start = -1;
  let from = options.fromIndex ?? 0;
  for (let i = 0; i <= occurrence; i++) {
    start = input.indexOf(original, from);
    if (start < 0) throw new Error(`Could not locate ${JSON.stringify(original)} in test input`);
    from = start + 1;
  }
  return {
    id: options.id ?? `issue-${start}`,
    start,
    end: start + original.length,
    original,
    accepted,
    category,
  };
}

function makeCase(
  input: string,
  goldIssues: GrammarGoldIssue[],
  overrides: Partial<GrammarGoldCase> = {}
): GrammarGoldCase {
  return {
    id: 'test-case',
    split: 'dev',
    stratum: goldIssues.length > 0 ? 'grammar' : 'clean',
    input,
    goldIssues,
    ...overrides,
  };
}

function stubOutcome(
  overrides: Partial<GrammarCaseOutcome> = {}
): GrammarCaseOutcome {
  const stratum: GrammarStratum = overrides.stratum ?? 'grammar';
  return {
    caseId: 'x',
    split: 'dev',
    stratum,
    input: '',
    expectedOutput: '',
    actualOutput: '',
    issues: [],
    diffHunks: [],
    introducedEdits: [],
    mustNotChangeViolations: [],
    residualErrors: 0,
    cleanControlChanged: false,
    exactCanonicalOutput: true,
    engine: {
      appliedCandidateCount: 0,
      suggestedCandidateCount: 0,
      suppressedCandidateCount: 0,
      appliedRuleIds: [],
      passesExecuted: 1,
      processingTimeMs: 1,
    },
    ...overrides,
  };
}

test('diff hunks reconstruct the output across insertions, deletions, replacements, repeats, and Unicode', () => {
  const samples = [
    '',
    'a',
    'The quick brown fox.',
    'The quick red fox.',
    'Hello  world.',
    'Hello world.',
    'wait for me .',
    'wait for me.',
    'The the cat sat on the mat.',
    'The cat sat on the mat.',
    'She go to school.',
    'She goes to school.',
    'Its a good day.',
    "It's a good day.",
    'naïve café — “quoted”',
    'naive cafe - "quoted"',
    'abc abc abc',
    'abc abc',
    'aaaaaaaa',
    'aaaaa',
    'x\ny\nz',
    'x\n\nz',
  ];
  for (const from of samples) {
    for (const to of samples) {
      const hunks = computeTextHunks(from, to);
      assert.equal(applyHunks(from, hunks), to, `reconstruct ${JSON.stringify(from)} -> ${JSON.stringify(to)}`);
    }
  }
  assert.deepEqual(computeTextHunks('same', 'same'), []);

  // A single edited word with a shared internal character coalesces to one hunk.
  const urlHunks = computeTextHunks(
    'Visit https://example.com for details.',
    'Visit https://example.org for details.'
  );
  assert.equal(urlHunks.length, 1);
  assert.equal(applyHunks('Visit https://example.com for details.', urlHunks), 'Visit https://example.org for details.');
});

test('scorer fixes a simple substitution inside a gold span', () => {
  const input = 'The dogs is barking.';
  const c = makeCase(input, [issue(input, 'is', ['are'], 'AGR')]);
  const scored = scoreGrammarOutput(c, 'The dogs are barking.');

  assert.equal(scored.issues[0].status, 'fixed');
  assert.equal(scored.issues[0].actualReplacement, 'are');
  assert.equal(scored.introducedEdits.length, 0);
  assert.equal(scored.residualErrors, 0);
  assert.equal(scored.exactCanonicalOutput, true);
});

test('scorer recognizes an insertion at the right edge of an issue span', () => {
  const input = 'She go to school.';
  const c = makeCase(input, [issue(input, 'go', ['goes'], 'AGR')]);
  const scored = scoreGrammarOutput(c, 'She goes to school.');

  assert.equal(scored.issues[0].status, 'fixed');
  assert.equal(scored.issues[0].actualReplacement, 'goes');
});

test('scorer recognizes accepted alternatives and deletion', () => {
  const input = 'The man who I met him yesterday is my uncle.';
  const c = makeCase(input, [issue(input, 'him ', [''], 'SYN')]);
  const scored = scoreGrammarOutput(c, 'The man who I met yesterday is my uncle.');

  assert.equal(scored.issues[0].status, 'fixed');
  assert.equal(scored.residualErrors, 0);

  const input2 = 'He is more taller than me.';
  const c2 = makeCase(input2, [
    issue(input2, 'more taller than me', ['taller than me', 'taller than I am'], 'SYN'),
  ]);
  const scored2 = scoreGrammarOutput(c2, 'He is taller than I am.');
  assert.equal(scored2.issues[0].status, 'fixed');
  assert.equal(scored2.exactCanonicalOutput, false);
});

test('scorer handles multiple issues independently', () => {
  const input = 'The dogs is barking and the cats is sleeping.';
  const c = makeCase(input, [
    issue(input, 'is', ['are'], 'AGR', { id: 'first', occurrence: 0 }),
    issue(input, 'is', ['are'], 'AGR', { id: 'second', occurrence: 1 }),
  ]);
  const scored = scoreGrammarOutput(c, 'The dogs are barking and the cats are sleeping.');

  assert.deepEqual(scored.issues.map((i) => i.status), ['fixed', 'fixed']);
  assert.equal(scored.residualErrors, 0);
});

test('scorer separates unfixed target issues from introduced edits', () => {
  const input = 'The dogs is barking loudly.';
  const c = makeCase(input, [issue(input, 'is', ['are'], 'AGR')]);
  const scored = scoreGrammarOutput(c, 'The dogs is barking loud.');

  assert.equal(scored.issues[0].status, 'unfixed');
  assert.equal(scored.introducedEdits.length, 1);
  assert.equal(scored.introducedEdits[0].reason, 'outside-target-spans');
  assert.equal(scored.residualErrors, 2);
});

test('scorer counts a modified span as incorrect when the replacement is not accepted', () => {
  const input = 'The dogs is barking.';
  const c = makeCase(input, [issue(input, 'is', ['are'], 'AGR')]);
  const scored = scoreGrammarOutput(c, 'The dogs be barking.');

  assert.equal(scored.issues[0].status, 'incorrect');
  assert.equal(scored.issues[0].actualReplacement, 'be');
  assert.equal(scored.introducedEdits.length, 0);
  assert.equal(scored.residualErrors, 1);
});

test('scorer handles a hunk that crosses a gold span as introduced + incorrect', () => {
  const input = 'unhappy';
  const c = makeCase(input, [issue(input, 'happy', ['glad'], 'WORD')]);
  const scored = scoreGrammarOutput(c, 'sad');

  assert.equal(scored.introducedEdits.length, 1);
  assert.equal(scored.introducedEdits[0].reason, 'crossed-target-span');
  assert.equal(scored.issues[0].status, 'incorrect');
  assert.equal(scored.issues[0].crossedByEdit, true);
  assert.equal(scored.residualErrors, 2);
});

test('scorer clamps a whitespace-boundary deletion to the adjacent gold span', () => {
  const input = 'The the cat sat on the mat.';
  const c = makeCase(input, [issue(input, 'The the', ['The'], 'SPELL')]);
  const scored = scoreGrammarOutput(c, 'The cat sat on the mat.');

  assert.equal(scored.introducedEdits.length, 0);
  assert.equal(scored.issues[0].status, 'fixed');
  assert.equal(scored.residualErrors, 0);

  const input2 = 'I am agree with you.';
  const c2 = makeCase(input2, [issue(input2, 'am agree', ['agree'], 'SYN')]);
  const scored2 = scoreGrammarOutput(c2, 'I agree with you.');
  assert.equal(scored2.introducedEdits.length, 0);
  assert.equal(scored2.issues[0].status, 'fixed');
});

test('scorer rotates a whitespace-boundary insertion into the adjacent gold span', () => {
  const input = 'By the time we arrived, the meeting already started.';
  const c = makeCase(input, [
    issue(input, 'already started', ['had already started'], 'TNS'),
  ]);
  const scored = scoreGrammarOutput(
    c,
    'By the time we arrived, the meeting had already started.'
  );

  assert.equal(scored.introducedEdits.length, 0);
  assert.equal(scored.issues[0].status, 'fixed');
  assert.equal(scored.issues[0].actualReplacement, 'had already started');
  assert.equal(scored.residualErrors, 0);
  assert.equal(scored.exactCanonicalOutput, true);
});

test('scorer keeps a separate adjacent correction as an introduced edit', () => {
  const input = 'She is married with a software engineer.';
  const c = makeCase(input, [issue(input, 'married with', ['married to'], 'PREP')]);
  const scored = scoreGrammarOutput(c, 'She is married to software engineer.');

  assert.equal(scored.issues[0].status, 'fixed');
  assert.equal(scored.issues[0].actualReplacement, 'married to');
  assert.equal(scored.introducedEdits.length, 1);
  assert.equal(scored.introducedEdits[0].reason, 'outside-target-spans');
  assert.equal(scored.residualErrors, 1);
});

test('clean controls are marked changed on any hunk and violations are tracked', () => {
  const input = 'Visit https://example.com for details.';
  const c = makeCase(input, [], {
    stratum: 'protected',
    mustNotChange: [{ start: 6, end: 25, reason: 'url' }],
  });
  const untouched = scoreGrammarOutput(c, input);
  assert.equal(untouched.cleanControlChanged, false);
  assert.equal(untouched.mustNotChangeViolations.length, 0);
  assert.equal(untouched.residualErrors, 0);

  const changed = scoreGrammarOutput(c, 'Visit https://example.org for details.');
  assert.equal(changed.cleanControlChanged, true);
  assert.equal(changed.mustNotChangeViolations.length, 1);
  assert.equal(changed.residualErrors, 1);
});

test('aggregate formulas account for fixed, unfixed, incorrect, and introduced errors', () => {
  const fixedIssue = (id: string, category: GrammarCategory) => ({
    issueId: id,
    category,
    start: 0,
    end: 1,
    original: 'x',
    accepted: ['y'],
    status: 'fixed' as const,
    actualReplacement: 'y',
    crossedByEdit: false,
  });
  const badIssue = (id: string, status: 'unfixed' | 'incorrect', category: GrammarCategory) => ({
    ...fixedIssue(id, category),
    status,
    actualReplacement: 'x',
  });
  const outcomes: GrammarCaseOutcome[] = [
    stubOutcome({
      caseId: 'doc-1',
      split: 'dev',
      stratum: 'grammar',
      issues: [fixedIssue('a', 'AGR'), fixedIssue('b', 'TNS')],
      residualErrors: 0,
    }),
    stubOutcome({
      caseId: 'doc-2',
      split: 'dev',
      stratum: 'grammar',
      issues: [fixedIssue('c', 'AGR'), badIssue('d', 'unfixed', 'AGR')],
      residualErrors: 1,
    }),
    stubOutcome({
      caseId: 'doc-3',
      split: 'holdout',
      stratum: 'grammar',
      issues: [badIssue('e', 'incorrect', 'PREP')],
      introducedEdits: [
        { start: 5, end: 6, replacement: 'z', reason: 'outside-target-spans' },
      ],
      residualErrors: 2,
    }),
    stubOutcome({
      caseId: 'doc-4',
      split: 'holdout',
      stratum: 'clean',
      residualErrors: 0,
    }),
    stubOutcome({
      caseId: 'doc-5',
      split: 'holdout',
      stratum: 'protected',
      introducedEdits: [{ start: 0, end: 1, replacement: 'q', reason: 'outside-target-spans' }],
      residualErrors: 1,
      cleanControlChanged: true,
    }),
  ];

  const m = summarizeGrammarOutcomes(outcomes);
  assert.equal(m.documents, 5);
  assert.equal(m.targetDocuments, 3);
  assert.equal(m.controlDocuments, 2);
  assert.equal(m.targetIssues, 5);
  assert.equal(m.fixedIssues, 3);
  assert.equal(m.unfixedIssues, 1);
  assert.equal(m.incorrectIssues, 1);
  assert.equal(m.introducedEdits, 2);
  assert.equal(m.residualErrors, 4);
  assert.equal(m.grossDeterministicResolution, 0.6);
  assert.equal(m.residualErrorBurden, 0.8);
  assert.equal(m.netErrorReduction, 0.2);
  assert.equal(m.autoApplyPrecision, 0.5); // 3 / (3 + 1 + 2)
  assert.equal(m.introducedEditRate, 0.3333); // 2 / 6
  assert.equal(m.cleanControlChangeRate, 0.5);
  assert.equal(m.cleanControlStability, 0.5);
  assert.equal(m.documentNoResidualRate, 0.4); // doc-1 and doc-4 only
  assert.equal(m.documentsNeedingReviewRate, 0.6);
  assert.equal(m.targetDocumentNoResidualRate, 0.3333); // doc-1 only

  const cats = summarizeGrammarCategories(outcomes);
  const agr = cats.find((c) => c.category === 'AGR')!;
  assert.equal(agr.total, 3);
  assert.equal(agr.fixed, 2);
  assert.equal(agr.unfixed, 1);
  assert.equal(agr.grossDeterministicResolution, 0.6667);
  assert.equal(cats.find((c) => (c.category as string) === 'STYLE'), undefined);
});

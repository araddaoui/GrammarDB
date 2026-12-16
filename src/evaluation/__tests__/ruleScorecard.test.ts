import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { AppliedEditTrace } from '../../engine/types';
import { buildRuleScorecard, replayEditTrace } from '../ruleScorecard';
import { GrammarCaseOutcome, GrammarGoldCase } from '../types';
import { scoreGrammarOutput } from '../scorer';

function outcome(
  input: string,
  actualOutput: string,
  trace: AppliedEditTrace[],
  gold: GrammarGoldCase
): GrammarCaseOutcome {
  const scored = scoreGrammarOutput(gold, actualOutput);
  return {
    ...scored,
    engine: {
      appliedCandidateCount: trace.length,
      suggestedCandidateCount: 0,
      suppressedCandidateCount: 0,
      appliedRuleIds: [...new Set(trace.map((edit) => edit.ruleId))],
      passesExecuted: Math.max(1, ...trace.map((edit) => edit.pass)),
      processingTimeMs: 1,
      editTrace: trace,
    },
  };
}

test('replay maps edits back to original coordinates across passes', () => {
  const input = 'She go to school.';
  const passOne: AppliedEditTrace[] = [
    { ruleId: 'R-AGR', pass: 1, start: 4, end: 6, original: 'go', replacement: 'goes' },
  ];
  const passTwo: AppliedEditTrace[] = [
    { ruleId: 'R-PUN', pass: 2, start: 19, end: 19, original: '', replacement: ' Now' },
  ];
  const replay = replayEditTrace(input, [...passOne, ...passTwo]);

  assert.equal(replay.text, 'She goes to school. Now');
  assert.deepEqual(
    replay.edits.map((edit) => [edit.ruleId, edit.originalStart, edit.originalEnd]),
    [
      ['R-AGR', 4, 6],
      ['R-PUN', 17, 17],
    ]
  );
});

test('scorecard credits a rule that fixes a gold issue', () => {
  const input = 'The dogs is barking.';
  const gold: GrammarGoldCase = {
    id: 'dogs',
    split: 'dev',
    stratum: 'grammar',
    input,
    goldIssues: [
      {
        id: 'i1',
        start: 9,
        end: 11,
        original: 'is',
        accepted: ['are'],
        category: 'AGR',
      },
    ],
  };
  const trace: AppliedEditTrace[] = [
    { ruleId: 'R-AGR', pass: 1, start: 9, end: 11, original: 'is', replacement: 'are' },
  ];
  const scorecard = buildRuleScorecard(
    [outcome(input, 'The dogs are barking.', trace, gold)],
    [
      {
        id: 'R-AGR',
        category: 'AGR',
        status: 'stable',
        priority: 1,
        description: 'test',
        match: { type: 'regex', pattern: 'x' },
        replacement: 'y',
        confidence: 0.98,
        autoApply: true,
        enabled: true,
        requires: [],
        guards: [],
        examples: { positive: [], negative: [] },
      },
    ]
  );

  assert.equal(scorecard.length, 1);
  assert.equal(scorecard[0].ruleId, 'R-AGR');
  assert.equal(scorecard[0].fixed, 1);
  assert.equal(scorecard[0].incorrect, 0);
  assert.equal(scorecard[0].introduced, 0);
  assert.equal(scorecard[0].opportunities, 1);
  assert.equal(scorecard[0].precision, 1);
  assert.equal(scorecard[0].appliedEdits, 1);
});

test('scorecard blames the rule that introduced an edit outside gold spans', () => {
  const input = 'The dogs are barking.';
  const gold: GrammarGoldCase = {
    id: 'clean',
    split: 'dev',
    stratum: 'clean',
    input,
    goldIssues: [],
  };
  const trace: AppliedEditTrace[] = [
    { ruleId: 'R-BAD', pass: 1, start: 20, end: 20, original: '', replacement: ' loudly' },
  ];
  const scorecard = buildRuleScorecard(
    [outcome(input, 'The dogs are barking loudly.', trace, gold)]
  );

  assert.equal(scorecard.length, 1);
  assert.equal(scorecard[0].ruleId, 'R-BAD');
  assert.equal(scorecard[0].introduced, 1);
  assert.equal(scorecard[0].fixed, 0);
  assert.equal(scorecard[0].precision, 0);
});

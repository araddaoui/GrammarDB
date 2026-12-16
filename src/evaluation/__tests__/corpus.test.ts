import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  canonicalExpectedOutput,
  GrammarCorpusValidationError,
  parseGrammarCorpus,
  validateGrammarCorpus,
} from '../corpus';

function validCorpus() {
  return {
    corpusId: 'test-corpus',
    version: '1.0.0',
    status: 'seed-provisional',
    description: 'unit test corpus',
    cases: [
      {
        id: 'case-1',
        split: 'dev',
        stratum: 'grammar',
        input: 'The dogs is barking.',
        expectedOutput: 'The dogs are barking.',
        goldIssues: [
          {
            id: 'issue-1',
            start: 9,
            end: 11,
            original: 'is',
            accepted: ['are'],
            category: 'AGR',
          },
        ],
      },
      {
        id: 'case-2',
        split: 'holdout',
        stratum: 'clean',
        input: 'This sentence is fine.',
        expectedOutput: 'This sentence is fine.',
        goldIssues: [],
      },
    ],
  };
}

test('valid corpus parses and canonical output applies issues in source order', () => {
  const corpus = parseGrammarCorpus(validCorpus());
  assert.equal(corpus.cases.length, 2);
  assert.equal(
    canonicalExpectedOutput('The dogs is barking.', corpus.cases[0].goldIssues),
    'The dogs are barking.'
  );
});

test('deletion is a valid accepted replacement', () => {
  const raw = validCorpus();
  raw.cases[0].goldIssues = [
    {
      id: 'issue-1',
      start: 9,
      end: 12,
      original: 'is ',
      accepted: [''],
      category: 'SYN',
    },
  ];
  raw.cases[0].expectedOutput = 'The dogs barking.';
  assert.equal(validateGrammarCorpus(raw).ok, true);
});

test('validation rejects mismatched original, bad offsets, and invalid categories', () => {
  const raw = validCorpus();
  raw.cases[0].goldIssues[0].original = 'are';
  raw.cases[0].goldIssues[0].start = 9;
  raw.cases[0].goldIssues[0].category = 'STYLE';
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('category must be one of')));
  assert.ok(result.errors.some((e) => e.includes('original does not match input slice')));
});

test('validation rejects out-of-bounds and inverted spans', () => {
  const raw = validCorpus();
  raw.cases[0].goldIssues[0].start = 11;
  raw.cases[0].goldIssues[0].end = 9;
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('start must be less than end')));
});

test('validation rejects accepted alternatives equal to the original or duplicated', () => {
  const raw = validCorpus();
  raw.cases[0].goldIssues[0].accepted = ['is', 'are', 'are'];
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('duplicate alternatives')));
  assert.ok(result.errors.some((e) => e.includes('must not include the unchanged original')));
});

test('validation rejects overlapping gold issues', () => {
  const raw = validCorpus();
  raw.cases[0].input = 'The dogs is barking.';
  raw.cases[0].expectedOutput = 'The dogs are bark.';
  raw.cases[0].goldIssues = [
    { id: 'a', start: 9, end: 13, original: 'is b', accepted: ['are b'], category: 'AGR' },
    { id: 'b', start: 12, end: 19, original: 'barking', accepted: ['bark'], category: 'WORD' },
  ];
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('must not overlap')));
});

test('validation rejects expectedOutput that disagrees with the canonical alternative', () => {
  const raw = validCorpus();
  raw.cases[0].expectedOutput = 'The dogs are barking!';
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('expectedOutput does not match')));
});

test('validation rejects mustNotChange overlapping a gold issue', () => {
  const raw = validCorpus();
  (raw.cases[0] as any).mustNotChange = [{ start: 4, end: 12, reason: 'overlaps issue' }];
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('overlaps a gold issue span')));
});

test('validation rejects duplicate case ids and malformed roots', () => {
  const raw = validCorpus();
  raw.cases[1].id = 'case-1';
  const result = validateGrammarCorpus(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('duplicate case id')));

  assert.throws(() => parseGrammarCorpus(null), GrammarCorpusValidationError);
  assert.throws(() => parseGrammarCorpus({ ...validCorpus(), status: 'unknown' }), GrammarCorpusValidationError);
});

test('checked-in grammar pilot corpus passes schema validation', () => {
  const corpusPath = path.resolve(
    import.meta.dirname,
    '..',
    '..',
    '..',
    'evaluation',
    'corpora',
    'grammar-pilot.v1.json'
  );
  const corpus = parseGrammarCorpus(JSON.parse(readFileSync(corpusPath, 'utf8')));
  assert.ok(corpus.cases.length > 0);
  assert.ok(corpus.cases.some((c) => c.split === 'dev'));
  assert.ok(corpus.cases.some((c) => c.split === 'holdout'));
  assert.ok(corpus.cases.some((c) => c.goldIssues.length === 0 && c.stratum === 'clean'));
  assert.ok(corpus.cases.some((c) => c.stratum === 'protected'));
  assert.ok(corpus.cases.some((c) => c.stratum === 'mixed'));
});

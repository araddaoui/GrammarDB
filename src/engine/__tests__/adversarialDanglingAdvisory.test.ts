import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  ADVERSARIAL_PASSAGE,
  ADVERSARIAL_PASSAGE_EXPECTED,
} from './fixtures/adversarialPassage';

/**
 * Five-paragraph adversarial tail submitted on 2026-12-22. It is identical to
 * the reviewed tail of ADVERSARIAL_PASSAGE except for one injected dangling
 * perfect-participle modifier: "Having finished the experiment, the results
 * were analysed carefully." The engine must decline to auto-apply an inferred
 * agent, surface advisory options instead, and still apply all 16 reviewed
 * deterministic corrections.
 */
const ORIGINAL_CLAUSE = 'The experiment was finished, and the results were analysed carefully.';
const DANGLING_CLAUSE = 'Having finished the experiment, the results were analysed carefully.';

const PASSAGE = ADVERSARIAL_PASSAGE.slice(
  ADVERSARIAL_PASSAGE.indexOf('Walking through the corridor, the lecture began without me.')
).replace(ORIGINAL_CLAUSE, DANGLING_CLAUSE);

const EXPECTED = ADVERSARIAL_PASSAGE_EXPECTED.slice(
  ADVERSARIAL_PASSAGE_EXPECTED.indexOf('When I walked through the corridor, the lecture began without me.')
).replace(ORIGINAL_CLAUSE, DANGLING_CLAUSE);

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const editKey = (edit: { ruleId: string; original: string; replacement: string }): string =>
  `${edit.ruleId}\u0000${edit.original}\u0000${edit.replacement}`;

const EXPECTED_EDITS = [
  ['SYN-DANG-GERUND-001', 'Walking through the corridor, the lecture began without me.', 'When I walked through the corridor, the lecture began without me.'],
  ['SYN-PARALLEL-LIST-001', 'and then they should write', 'and then to write'],
  ['SYN-FRAGMENT-REL-001', '. Which surprised everyone.', ', which surprised everyone.'],
  ['ART-MISSING-INDEFINITE-OBJECT-001', 'bought book', 'bought a book'],
  ['ART-MISSING-INDEFINITE-OBJECT-001', 'gave presentation', 'gave a presentation'],
  ['ART-ABSTRACT-MASS-001', 'The knowledge is', 'Knowledge is'],
  ['ART-ABSTRACT-MASS-001', 'the life is', 'life is'],
  ['SYN-IT-EXTRAPOSITION-001', 'Is important to', 'It is important to'],
  ['SYN-EXISTENTIAL-THERE-001', 'exist many reasons', 'there are many reasons'],
  ['TENSE-COORD-LIST-001', 'entered the lab, checks the equipment, and then started', 'entered the lab, checked the equipment, and then started'],
  ['SYN-NEG-INVERSION-001', 'Rarely he explains', 'Rarely does he explain'],
  ['SYN-NEG-INVERSION-001', 'never he asks', 'never does he ask'],
  ['AGR-HEAD-001', 'are', 'is'],
  ['COND-APODOSIS-WILL-001', 'will', 'would'],
  ['AGR-COLLECTIVE-VERB-001', 'The committee have', 'The committee has'],
  ['AGR-COLLECTIVE-PRON-001', 'their', 'its'],
].map(([ruleId, original, replacement]) => ({ ruleId, original, replacement }));

test('dangling advisory passage: exact output and 16 attributed corrections', () => {
  const result = engine.process(PASSAGE, autoConfig);
  assert.equal(result.outputText, EXPECTED);
  assert.equal(result.passesExecuted, 2);
  assert.equal(result.appliedCandidates.length, 16);
  assert.deepEqual(
    result.appliedCandidates.map(editKey).sort(),
    EXPECTED_EDITS.map(editKey).sort()
  );
});

test('dangling advisory passage: inferred agent stays advisory, never auto-applied', () => {
  const result = engine.process(PASSAGE, autoConfig);
  assert.equal(result.outputText.includes(DANGLING_CLAUSE), true);
  assert.deepEqual(
    result.suggestedCandidates.map((candidate) => candidate.ruleId),
    ['SYN-DANG-PERF-INTR-001', 'CONCISE-EXPLETIVE-NOTE-001']
  );
  assert.equal(result.suggestedCandidates[0].replacement, 'After the researchers finished the experiment');
});

test('dangling advisory passage: duplicate "that that" is guard-suppressed', () => {
  const result = engine.process(PASSAGE, autoConfig);
  assert.equal(result.suppressedCandidates.length, 1);
  const [suppressed] = result.suppressedCandidates;
  assert.equal(suppressed.ruleId, 'SPELL-DUP-001');
  assert.equal(suppressed.original, 'that that');
  assert.equal(suppressed.status, 'suppressed_by_guard');
  assert.equal(result.outputText.includes('I know that that approach works.'), true);
});

test('dangling advisory passage: protected and reviewed spans survive intact', () => {
  const { outputText } = engine.process(PASSAGE, autoConfig);
  for (const kept of [
    '"These results does not supports the theory."',
    'The behaviour of the group had had a lasting effect',
    'Between you and me, if I were you, I would ask for help.',
    'Whom did you invite, and who invited you?',
    "my sisters-in-law's house is near the river",
    'the data was collected in 2020',
    'Each of the participants was interviewed, and neither of them was nervous.',
    'The staff are friendly, and the news is good.',
    'It is very, very important to read the full report',
    'https://example.org/paper',
    'doi:10.1000/xyz123',
    '[[1]](#_ftn1)',
    '[[1]](#_ftnref1) Johnson, M. (2023). Writing in a Second Language. Journal of Applied Linguistics.',
    'He is not only a skilled linguist but also teaches with great enthusiasm.',
  ]) {
    assert.equal(outputText.includes(kept), true, `protected control missing: ${kept}`);
  }
});

test('dangling advisory passage: author revisions are distinct and the reviewed option is a fixed point', () => {
  const result = engine.process(PASSAGE, autoConfig);
  assert.equal(result.stylisticAdvisories?.length, 1);
  const [advisory] = result.stylisticAdvisories ?? [];
  assert.equal(advisory.originalSentence.trim(), DANGLING_CLAUSE);
  assert.equal(advisory.suggestions.length, 3);
  assert.equal(new Set(advisory.suggestions).size, 3);
  assert.equal(advisory.suggestions[2].trim(), ORIGINAL_CLAUSE);

  // Adopting the reviewed author revision reproduces the adversarial expected tail.
  const adopted = EXPECTED.replace(DANGLING_CLAUSE, advisory.suggestions[2].trim());
  assert.equal(adopted, ADVERSARIAL_PASSAGE_EXPECTED.slice(ADVERSARIAL_PASSAGE_EXPECTED.indexOf('When I walked through the corridor, the lecture began without me.')));
  const second = engine.process(adopted, autoConfig);
  assert.equal(second.hasChanged, false);
  assert.equal(second.appliedCandidates.length, 0);
});

test('dangling advisory passage: engine output is a fixed point', () => {
  const once = engine.process(PASSAGE, autoConfig);
  const twice = engine.process(once.outputText, autoConfig);
  assert.equal(twice.hasChanged, false);
  assert.equal(twice.outputText, once.outputText);
  assert.equal(twice.appliedCandidates.length, 0);
});

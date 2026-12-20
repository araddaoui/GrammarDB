import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';
import {
  ADVERSARIAL_PASSAGE,
  ADVERSARIAL_PASSAGE_EXPECTED,
} from './fixtures/adversarialPassage';

const engine = new IdiomOptimaEngine();
const auto = (text: string): string =>
  engine.process(text, { mode: 'autoApply' } as EngineConfig).outputText;

// Regression coverage for the fifty-sentence adversarial passage. The full
// expected text pins deterministic corrections across every covered family;
// the control assertions below make the protected spans explicit so a failure
// says immediately what kind of corruption occurred.
test('adversarial passage: every intended correction is applied deterministically', () => {
  const output = auto(ADVERSARIAL_PASSAGE);
  assert.equal(output, ADVERSARIAL_PASSAGE_EXPECTED);
});

test('adversarial passage: no harmful edits are introduced', () => {
  const output = auto(ADVERSARIAL_PASSAGE);

  const forbidden = [
    'sented',
    'useded',
    'not only is',
    'would come',
    'would begin',
    'a few waters',
    'lets him',
    'The staff is friendly',
    '  ',
  ];
  for (const bad of forbidden) {
    assert.equal(output.includes(bad), false, `output must not contain ${JSON.stringify(bad)}`);
  }
});

test('adversarial passage: protected spans and reviewed controls stay intact', () => {
  const output = auto(ADVERSARIAL_PASSAGE);

  const required = [
    '"These results does not supports the theory."',
    'https://example.org/paper',
    'doi:10.1000/xyz123',
    '[[1]](#_ftn1)',
    '[[1]](#_ftnref1) Johnson, M. (2023). Writing in a Second Language. Journal of Applied Linguistics.',
    'He is not only a skilled linguist but also teaches with great enthusiasm.',
    'The behaviour of the group had had a lasting effect, and I know that that approach works.',
    'It is very, very important to read the full report',
    'The staff are friendly, and the news is good.',
    'There is a little water in the tank.',
    'If the board had approved the plan, we would have finished by now.',
    'Rarely does he explain the method, and never does he ask questions.',
  ];
  for (const good of required) {
    assert.equal(output.includes(good), true, `output must contain ${JSON.stringify(good)}`);
  }
});

test('adversarial passage: a second application is a fixed point', () => {
  const once = auto(ADVERSARIAL_PASSAGE);
  const twice = engine.process(once, { mode: 'autoApply' } as EngineConfig);
  assert.equal(twice.hasChanged, false, 'second application must not change the text');
  assert.equal(twice.outputText, once);
  assert.equal(
    twice.appliedCandidates.length,
    0,
    'second application must not auto-apply any candidates'
  );
});

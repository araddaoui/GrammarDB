import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { analyzeBroadCoverage } from '../broadCoverage';
import { spellWord } from '../spellcheck';

function candidatesFor(text: string, ruleId: string) {
  return analyzeBroadCoverage(text, []).filter((candidate) => candidate.ruleId === ruleId);
}

function replacements(text: string, ruleId: string): string[] {
  return candidatesFor(text, ruleId).map((candidate) => `${candidate.original}->${candidate.replacement}`);
}

test('known typos are corrected from the curated lexicon', () => {
  assert.deepEqual(replacements('He wrote woth a pen.', 'BC-SPELL-TYPO-001'), ['woth->with']);
  assert.deepEqual(replacements('This is teh test.', 'BC-SPELL-TYPO-001'), ['teh->the']);
});

test('unknown words receive a dictionary suggestion only when close', () => {
  const result = spellWord('woth');
  assert.equal(result.correct, false);
  assert.ok(result.suggestions.includes('with'));
  assert.equal(spellWord('with').correct, true);
});

test('several requires a plural count noun', () => {
  assert.deepEqual(replacements('It has several adverse effect.', 'BC-DET-COUNT-001'), ['effect->effects']);
  assert.deepEqual(replacements('It has several adverse effects.', 'BC-DET-COUNT-001'), []);
});

test('mass nouns reject false plurals', () => {
  assert.deepEqual(replacements('The musculatures grows.', 'BC-MASS-PLURAL-001'), ['musculatures->musculature']);
  assert.deepEqual(replacements('The musculature grows.', 'BC-MASS-PLURAL-001'), []);
});

test('plural subjects take plural verbs', () => {
  assert.deepEqual(replacements('Steroids renders the effect.', 'BC-SVA-PLURAL-001'), ['renders->render']);
  assert.deepEqual(replacements('Steroids render the effect.', 'BC-SVA-PLURAL-001'), []);
});

test('coordinated subjects take plural verbs', () => {
  assert.deepEqual(
    replacements("The author and the athlete's body registers the gain.", 'BC-SVA-COORD-001'),
    ['registers->register']
  );
  assert.deepEqual(
    replacements("The author and the athlete's body register the gain.", 'BC-SVA-COORD-001'),
    []
  );
});

test('singular subjects take third-person singular verbs', () => {
  assert.deepEqual(replacements('The athlete render the gain.', 'BC-SVA-SINGULAR-001'), ['render->renders']);
  assert.deepEqual(replacements('The athlete renders the gain.', 'BC-SVA-SINGULAR-001'), []);
});

test('person + body-part compounds become possessives', () => {
  assert.deepEqual(replacements('It rewires the writer brain.', 'BC-POSS-COMPOUND-001'), ["writer->writer's"]);
  assert.deepEqual(replacements("It rewires the writer's brain.", 'BC-POSS-COMPOUND-001'), []);
});

test('an adjective before another adjective becomes an adverb', () => {
  assert.deepEqual(
    replacements('It leaves cognitive dysfunctional effects.', 'BC-ADV-ADJ-001'),
    ['cognitive->cognitively']
  );
  assert.deepEqual(
    replacements('It leaves cognitively dysfunctional effects.', 'BC-ADV-ADJ-001'),
    []
  );
});

test('plural antecedents suggest a plural possessive pronoun', () => {
  // "consult his doctor" is a suggestion, never an auto-applied edit.
  const candidates = candidatesFor('Athletes should consult his doctor.', 'BC-PRON-AGR-001');
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].replacement, 'their');
});

test('coordinated gerunds stay parallel', () => {
  assert.deepEqual(
    replacements('They are holding and inject the dose.', 'BC-PARALLEL-001'),
    ['inject->injecting']
  );
  assert.deepEqual(
    replacements('They are holding and injecting the dose.', 'BC-PARALLEL-001'),
    []
  );
});

test('possessive "its" becomes "it\'s" before a determiner or auxiliary', () => {
  assert.deepEqual(replacements('Its a good day.', 'BC-CONTRACTION-ITS-001'), ["Its->It's"]);
  assert.deepEqual(replacements('Its not working.', 'BC-CONTRACTION-ITS-001'), ["Its->It's"]);
  assert.deepEqual(replacements('The company protects its profits.', 'BC-CONTRACTION-ITS-001'), []);
  assert.deepEqual(replacements('The plan has its own merits.', 'BC-CONTRACTION-ITS-001'), []);
});

test('relative clauses keep their own subject', () => {
  // A relative clause with its own subject must not lend that subject to the
  // antecedent ("*the book which I read -> reads*").
  assert.deepEqual(replacements('The book which I read was good.', 'BC-SVA-SINGULAR-001'), []);
  assert.deepEqual(replacements('The book which I read was good.', 'BC-SVA-PLURAL-001'), []);

  // A matrix verb separated from its antecedent by a relative clause that has
  // its own overt subject is treated as ambiguous and left untouched.
  assert.deepEqual(
    replacements('The book which the committee gave to the students were long.', 'BC-SVA-SINGULAR-001'),
    []
  );
});

test('an "of" phrase antecedent is too ambiguous to auto-correct', () => {
  const text =
    'The summary of all the submitted research articles, which was reviewed by two senior editors, have been rejected due to lack of evidence.';
  const candidates = analyzeBroadCoverage(text, []);
  assert.deepEqual(
    candidates.map((candidate) => `${candidate.original}->${candidate.replacement}`),
    ['have->has']
  );
});

test('lexical collocations are normalised', () => {
  assert.deepEqual(replacements('Open AI released a model.', 'BC-COLLOC-001'), ['Open AI->OpenAI']);
  assert.deepEqual(replacements('OpenAI released a model.', 'BC-COLLOC-001'), []);
});

test('mass-noun correction keeps following agreement consistent', () => {
  const candidates = analyzeBroadCoverage('The musculatures of body builders grows.', []);
  const mass = candidates.find((candidate) => candidate.ruleId === 'BC-MASS-PLURAL-001');
  const agreement = candidates.find((candidate) => candidate.ruleId.startsWith('BC-SVA'));
  assert.equal(mass?.replacement, 'musculature');
  // The head becomes the uncountable singular, so "grows" stays correct.
  assert.equal(agreement, undefined);
});

test('protected spans block broad-coverage edits', () => {
  const text = 'He wrote woth a pen.';
  const start = text.indexOf('woth');
  const candidates = analyzeBroadCoverage(text, [
    { start, end: start + 4, kind: 'user-locked' },
  ]);
  assert.equal(candidates.length, 0);
});

test('clean prose produces no analyser candidates', () => {
  for (const text of [
    'The authors register the gain.',
    'The musculature grows with training.',
    'OpenAI released a model.',
    'The athlete renders the gain.',
  ]) {
    assert.deepEqual(analyzeBroadCoverage(text, []), []);
  }
});

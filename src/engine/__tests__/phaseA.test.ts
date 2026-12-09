import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';

const engine = new IdiomOptimaEngine();
const auto = (text: string): string =>
  engine.process(text, { mode: 'autoApply', minAutoApplyConfidence: 0.98 } as EngineConfig).outputText;

test('closes the certified article gap (an university -> a university)', () => {
  assert.equal(auto('An university in Tehran faced this challenge at a rapid pace.'), 'A university in Tehran faced this challenge at a rapid pace.');
});

test('closes the certified plural copula gap (findings is -> findings are)', () => {
  assert.equal(auto('The findings is consistent with the wealth model.'), 'The findings are consistent with the wealth model.');
});

test('closes the certified singular copula gap (study are -> study is)', () => {
  assert.equal(auto('A study are needed to settle the debate.'), 'A study is needed to settle the debate.');
});

test('closes the doubled-subject gap', () => {
  assert.equal(auto('This approach it shows the trend clearly.'), 'This approach shows the trend clearly.');
  assert.equal(auto('The army they advanced toward the objective.'), 'The army advanced toward the objective.');
});

test('article sound model fixes a-vowel words including apple', () => {
  assert.equal(auto('This is a apple.'), 'This is an apple.');
});

test('quotes are protected by default (guard-003)', () => {
  assert.equal(auto('He said "This is  a test."'), 'He said "This is  a test."');
});

test('quotes can be opted out of with protectQuotes: false', () => {
  const out = engine.process('He said "This is  a test."', { mode: 'autoApply', protectQuotes: false }).outputText;
  assert.equal(out, 'He said "This is a test."');
});

test('broad coverage closes the analyser-backed agreement gaps', () => {
  assert.equal(auto('The dogs is barking loudly.'), 'The dogs are barking loudly.');
  assert.equal(auto('The information are accurate.'), 'The information is accurate.');
  assert.equal(auto('She go to school every day.'), 'She goes to school every day.');
});

test('restraint: parser-only gaps remain unapplied', () => {
  for (const s of ['He is more taller than me.', 'I am agree with you.']) {
    assert.equal(auto(s), s);
  }
});

test('restraint: clean academic prose is untouched', () => {
  for (const s of [
    'A university was founded in 1890.',
    'An hour has passed.',
    'This is an apple.',
    'The results show a clear trend.',
  ]) {
    assert.equal(auto(s), s);
  }
});

test('phase 1 families correct a mixed-error paragraph without fragments', () => {
  const input =
    'They have to expressing their ideas clearly. If a researcher would have access to a good editor, the manuscript will be more likely accepted. A colleague told me that she does not never submit a paper without a editor reading it first, and her advice was simple: she said me to read every sentence aloud. They are interested on the topic and arrive to a conclusion, although the support has not grown as quicker as demand. The methodology is more better than the one used before, although it is less accurate then it claims. The reason for the delay is because the equipment was broken. She suggested me to repeat the test, and he asked me that whether I could attend. The childrens books were on the teacher desk, and there was little errors in the data. She enjoys to read novels, and I look forward to meet her.';
  const expected =
    "They have to express their ideas clearly. If a researcher had access to a good editor, the manuscript would be more likely to be accepted. A colleague told me that she does not ever submit a paper without an editor reading it first, and her advice was simple: she told me to read every sentence aloud. They are interested in the topic and arrive at a conclusion, although the support has not grown as quickly as demand. The methodology is better than the one used before, although it is less accurate than it claims. The reason for the delay is that the equipment was broken. She suggested that I repeat the test, and he asked me whether I could attend. The children's books were on the teacher's desk, and there were few errors in the data. She enjoys reading novels, and I look forward to meeting her.";
  assert.equal(auto(input), expected);
});

test('negated auxiliaries and past forms are never inflected for agreement', () => {
  assert.equal(auto("He doesn't know the answer."), "He doesn't know the answer.");
  assert.equal(auto('If a researcher had access, the paper would improve.'), 'If a researcher had access, the paper would improve.');
});

test('no corrections are applied inside quotation marks', () => {
  const quoted = 'She said, "These results do not supports the theory."';
  assert.equal(auto(quoted), quoted);
});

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

test('analyser closes the double-comparative and copula+agree gaps', () => {
  assert.equal(auto('He is more taller than me.'), 'He is taller than me.');
  assert.equal(auto('I am agree with you.'), 'I agree with you.');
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
    'They have to expressing their ideas clearly. If a researcher would have access to a good editor, the manuscript will be more likely accepted. A colleague told me that she does not never submit a paper without a editor reading it first, and her advice was simple: she said me to read every sentence aloud. They are interested on the topic and arrive to a conclusion, although the support has not grown as quicker as demand. The methodology is more better than the one used before, although it is less accurate then it claims. The reason for the delay is because the equipment was broken. She suggested me to repeat the test, and he asked me that whether I could attend. The childrens books were on the teacher desk, and there was less errors in the data. She enjoys to read novels, and I look forward to meet her.';
  const expected =
    "They have to express their ideas clearly. If a researcher had access to a good editor, the manuscript would be more likely to be accepted. A colleague told me that she does not ever submit a paper without an editor reading it first, and her advice was simple: she told me to read every sentence aloud. They are interested in the topic and arrive at a conclusion, although the support has not grown as quickly as demand. The methodology is better than the one used before, although it is less accurate than it claims. The reason for the delay is that the equipment was broken. She suggested that I repeat the test, and he asked me whether I could attend. The children's books were on the teacher's desk, and there were fewer errors in the data. She enjoys reading novels, and I look forward to meeting her.";
  assert.equal(auto(input), expected);
});

test('negated auxiliaries and past forms are never inflected for agreement', () => {
  assert.equal(auto("He doesn't know the answer."), "He doesn't know the answer.");
  assert.equal(auto('If a researcher had access, the paper would improve.'), 'If a researcher had access, the paper would improve.');
});

test('proper-name subjects keep their lexical number', () => {
  assert.equal(auto('The Beatles were popular.'), 'The Beatles were popular.');
  assert.equal(auto('The Smiths were here.'), 'The Smiths were here.');
});

test('an explicit passive agent is used for dangling-agent rewrites', () => {
  const text = 'Having finished the experiment, the results were analysed by me.';
  assert.equal(auto(text), 'When I had finished the experiment, the results were analysed by me.');
});

test('no corrections are applied inside quotation marks', () => {
  const quoted = 'She said, "These results does not supports the theory."';
  assert.equal(auto(quoted), quoted);
});

test('the multilingual-researchers paragraph is cleaned deterministically', () => {
  const input = `Multilingual researchers faces a double burden when they writes for international journals. First, they must master the content of their field, and second, they have to expressing it in a language that is not their own. The number of scholars who publishes in English have grown rapidly, but the support available has not grown as quicker as demand. Many researchers reports that reviewers criticise their language more than their arguments. If a researcher would have access to a good editor, the manuscript will be more likely accepted. A colleague told me that she doesn't never submit a paper without a editor reading it first. Her advice were simple: she said me to read every sentence aloud. I have gone through this process myself, and it was a revelation who changed how I write. There are several kinds of error that appears again and again. Some writers uses the wrong tense; they describes a finished experiment in the present, while the results were gathered last year. A third group confuses prepositions, so they are interested on a topic, depending on the context, and arrive to a conclusion. Neither the students nor the supervisor were aware of the problem. The committee, who met on Tuesday, have not yet reached their decision. Whom do you think wrote the report? Between you and me, the methodology is more better than the one used before, although it is less accurate then it claims. Walking through the corridor, the lecture began without me. The reason for the delay is because the equipment was broken. She suggested me to repeat the test, and he asked me that whether I could attend. The study was long, it took three years. Which surprised everyone. The participants were asked to read the text, to answer the questions, and then they should write a summary. He is not only a skilled linguist but also teaches with great enthusiasm. The childrens books were on the teacher desk. There was little errors in the data, but The number of participants is enough. My sisters-in-law's house is the most biggest on the street. He asked where the library was. If I were you, I would have asked for help. She enjoys to read novels, and I look forward to meet you. She said, "These results does not supports the theory." The behaviour of the group had had a lasting effect, and I know that that approach works. [[1]](#_ftn1) [[1]](#_ftnref1) Johnson, M. (2023). Writing in a Second Language. Journal of Applied Linguistics.`;
  const expected = `Multilingual researchers face a double burden when they write for international journals. First, they must master the content of their field, and second, they have to express it in a language that is not their own. The number of scholars who publish in English has grown rapidly, but the support available has not grown as quickly as demand. Many researchers report that reviewers criticise their language more than their arguments. If a researcher had access to a good editor, the manuscript would be more likely to be accepted. A colleague told me that she doesn't ever submit a paper without an editor reading it first. Her advice was simple: she told me to read every sentence aloud. I have gone through this process myself, and it was a revelation that changed how I write. There are several kinds of error that appear again and again. Some writers use the wrong tense; they describe a finished experiment in the present, while the results were gathered last year. A third group confuses prepositions, so they are interested in a topic, depending on the context, and arrive at a conclusion. Neither the students nor the supervisor was aware of the problem. The committee, which met on Tuesday, has not yet reached its decision. Who do you think wrote the report? Between you and me, the methodology is better than the one used before, although it is less accurate than it claims. When I walked through the corridor, the lecture began without me. The reason for the delay is that the equipment was broken. She suggested that I repeat the test, and he asked me whether I could attend. The study was long; it took three years, which surprised everyone. The participants were asked to read the text, to answer the questions, and then to write a summary. He not only is a skilled linguist but also teaches with great enthusiasm. The children's books were on the teacher's desk. There were few errors in the data, but the number of participants is enough. My sisters-in-law's house is the biggest on the street. He asked where the library was. If I were you, I would have asked for help. She enjoys reading novels, and I look forward to meeting you. She said, "These results does not supports the theory." The behaviour of the group had had a lasting effect, and I know that that approach works. [[1]](#_ftn1) [[1]](#_ftnref1) Johnson, M. (2023). Writing in a Second Language. Journal of Applied Linguistics.`;
  assert.equal(auto(input), expected);
});

test('pre-corrected there-insertion does not reverse kind-relative agreement', () => {
  assert.equal(
    auto('There is several kinds of error that appears again and again.'),
    'There are several kinds of error that appear again and again.'
  );
  assert.equal(
    auto('There is a kind of error that appear again and again.'),
    'There is a kind of error that appears again and again.'
  );
});

test('institutional collectives settle on one US/neutral style', () => {
  assert.equal(
    auto('The committee, who met on Tuesday, have not yet reached their decision.'),
    'The committee, which met on Tuesday, has not yet reached its decision.'
  );
  // Human collectives keep British-style plural agreement untouched.
  assert.equal(
    auto('The family, who met on Tuesday, have not yet reached their decision.'),
    'The family, who met on Tuesday, have not yet reached their decision.'
  );
});

test('curly apostrophes survive untouched', () => {
  const text = 'The children\u2019s books were on the teacher\u2019s desk.';
  assert.equal(auto(text), text);
});

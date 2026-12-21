import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';

const engine = new IdiomOptimaEngine();
const config: EngineConfig = { mode: 'autoApply' };
const auto = (text: string): string => engine.process(text, config).outputText;

// Wave 0 precision regressions. Each entry used to be overcorrected; the
// expected output is either the correct repair or deliberate restraint.
const CASES: Array<[string, string]> = [
  ['He is best student in class.', 'He is the best student in class.'],
  ['She is tallest girl in school.', 'She is the tallest girl in school.'],
  ['He is capable to do it.', 'He is capable of doing it.'],
  ['He asked where was I going.', 'He asked where I was going.'],
  ['He may goes.', 'He may go.'],
  ['Rarely he goes out.', 'Rarely does he go out.'],
  ['He is the man who he called me.', 'He is the man who called me.'],
  ['A few information was given.', 'A little information was given.'],
  ['She gave me two advices.', 'She gave me two pieces of advice.'],
  ['He hurt hisself.', 'He hurt himself.'],
  ['Not only he but also she are here.', 'Not only he but also she is here.'],
  ['Not only he refused to comply, but also she presented a counterargument.', 'Not only did he refuse to comply, but she also presented a counterargument.'],
  ['The book which it was on the table is old.', 'The book which was on the table is old.'],
  ['The book that he read it was old.', 'The book that he read was old.'],
];

const UNCHANGED: string[] = [
  'Had I knew, I would have come.',
  'He said that, he was tired.',
  'She set the book on the table.',
  'I was born in 1990.',
  'He ran fast so that catch the bus.',
  'Fifty percent of the class are girls.',
  'A little water is fine.',
  'There is little water in the tank.',
  'She made a research.',
  'The staff made a research on competitors.',
  'The committee has reached its decision.',
  'The staff are friendly, and the news is good.',
  // Complementizer "that" must not be treated as a relative pronoun.
  'He said that the research findings were better.',
  'The professor explained that the results were significant.',
  'The report says that the data are reliable.',
  'He said that it was important.',
  'He reminded us that it was important.',
  'He said that he called me.',
  'She told me that she saw him.',
  'He said that they are ready.',
  'She said that they are ready.',
  'He said that he was tired.',
  // Compound nouns and plural-only nouns.
  'She has several language courses.',
  'His earnings were high.',
  'The goods are here.',
  // Ditransitive relative clauses keep their indirect object.
  'The book that he gave me was old.',
  // Wave 2 valency guards: lexicalised gerund nouns, perception/causative
  // verbs, and lexicalised \"too...to\" nouns stay untouched.
  'She manages accounting.',
  'The company agreed accounting.',
  'The professor encouraged them not to give up.',
  'I saw him running.',
  'We heard her singing.',
  'She made him rewrite the report.',
  'The room was too small for the meeting.',
  'The meeting was too important to miss.',
  'I was too busy to meetings.',
  'He left without informing anybody.',
  'He went without saying goodbye.',
  // Complementizer \"that\" and non-relative contexts are not \"whose\".
  'The report shows that its profits fell.',
  'The fact that its main objective is to promote cooperation is important.',
  'The company announced that its profits fell.',
  // Reported wh-questions and relative clauses.
  'One of them asked me where I was working before I joined the university.',
  'Yesterday, the professor who teaches several courses arrived.',
];

test('wave 0 precision regressions use the correct repair', () => {
  for (const [input, expected] of CASES) {
    const output = auto(input);
    assert.equal(output, expected, `input: ${input}`);
    const second = engine.process(output, config);
    assert.equal(second.hasChanged, false, `second pass changed: ${output}`);
    assert.equal(second.outputText, output, `second pass output drifted: ${output}`);
  }
});

test('wave 0 precision regressions leave valid or ambiguous forms untouched', () => {
  for (const sentence of UNCHANGED) {
    assert.equal(auto(sentence), sentence, `control changed: ${sentence}`);
  }
});

test('unsafe mass-article edits are not auto-applied over collocations or quantifiers', () => {
  const research = engine.process('She made a research.', config);
  assert.equal(research.outputText, 'She made a research.');
  assert.equal(research.outputText.includes('made research'), false);
  const suggestion = research.candidates.find((candidate) => candidate.ruleId === 'COLLOC-RESEARCH-MAKE-001');
  assert.equal(suggestion?.replacement, 'conducted research');

  const quantifier = engine.process('A few information was given.', config);
  assert.equal(quantifier.outputText, 'A little information was given.');

  const counted = engine.process('She gave me two advices.', config);
  assert.equal(counted.outputText, 'She gave me two pieces of advice.');
});

test('dialect and notional agreement are not overcorrected', () => {
  assert.equal(auto('Fifty percent of the class are girls.'), 'Fifty percent of the class are girls.');
  assert.equal(auto('The staff are friendly.'), 'The staff are friendly.');
  assert.equal(auto('The family, who met on Tuesday, have not yet reached their decision.'), 'The family, who met on Tuesday, have not yet reached their decision.');
  assert.equal(auto('The data are ready.'), 'The data are ready.');
});

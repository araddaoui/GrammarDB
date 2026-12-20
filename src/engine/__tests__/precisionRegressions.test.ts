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

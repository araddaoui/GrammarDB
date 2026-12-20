import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';

const engine = new IdiomOptimaEngine();
const auto = (text: string): string =>
  engine.process(text, { mode: 'autoApply' } as EngineConfig).outputText;

// Held-out sentences used to widen deterministic coverage beyond the original
// fifty-sentence passage. Each pair exercises one coverage-gap rule family;
// the restraint list below pins sentences that must remain untouched.
const CASES: Array<[string, string]> = [
  ['She has been working here since she is young.', 'She has been working here since she was young.'],
  ['He told to me that he was tired.', 'He told me that he was tired.'],
  ['She is good in mathematics.', 'She is good at mathematics.'],
  ['He is afraid from dogs.', 'He is afraid of dogs.'],
  ['He is scared from dogs.', 'He is scared of dogs.'],
  ['It is raining, isnt it?', "It is raining, isn't it?"],
  ['Hardly he ever comes late.', 'Hardly does he ever come late.'],
  ['No sooner we had left than it started raining.', 'No sooner had we left than it started raining.'],
  ['Only then I realized my mistake.', 'Only then did I realize my mistake.'],
  ['Ten years are a long time.', 'Ten years is a long time.'],
  ['Mathematics are my favourite subject.', 'Mathematics is my favourite subject.'],
  ['The news are surprising.', 'The news is surprising.'],
  ['One of my friend lives in Paris.', 'One of my friends lives in Paris.'],
  ['Both of the student are here.', 'Both of the students are here.'],
  ['All of the student have left.', 'All of the students have left.'],
  ['Every students must register.', 'Every student must register.'],
  ['Every days he runs.', 'Every day he runs.'],
  ['Another people arrived.', 'Other people arrived.'],
  ['The whole the class was quiet.', 'The whole class was quiet.'],
  ['He is a NBA player.', 'He is an NBA player.'],
  ['Their is a problem.', 'There is a problem.'],
  ['She is used to wake up early.', 'She is used to waking up early.'],
  ['He insisted to pay.', 'He insisted on paying.'],
  ['She keeps to interrupt.', 'She keeps interrupting.'],
  ['He postponed to leave.', 'He postponed leaving.'],
  ['They considered to move.', 'They considered moving.'],
  ['She admitted to make a mistake.', 'She admitted making a mistake.'],
  ['He bought two loafs of bread.', 'He bought two loaves of bread.'],
  ['She has three sister-in-laws.', 'She has three sisters-in-law.'],
  ['We have too much assignments.', 'We have too many assignments.'],
  ['There are too much water in the tank.', 'There is too much water in the tank.'],
  ['There are too many water in the tank.', 'There is too much water in the tank.'],
  ['She has many money.', 'She has much money.'],
  ['He is the tallest of the two.', 'He is the taller of the two.'],
  ['He is enough intelligent to pass.', 'He is intelligent enough to pass.'],
  ['She plays piano.', 'She plays the piano.'],
  ['I go to work by foot.', 'I go to work on foot.'],
  ['She goes to home.', 'She goes home.'],
  ['We need to focus in grammar.', 'We need to focus on grammar.'],
  ['She is famous of her research.', 'She is famous for her research.'],
  ['The room is full with people.', 'The room is full of people.'],
  ['She is worried for the exam.', 'She is worried about the exam.'],
  ['He is accustomed with hard work.', 'He is accustomed to hard work.'],
  ['He is addicted with coffee.', 'He is addicted to coffee.'],
  ['The key of success is hard work.', 'The key to success is hard work.'],
  ['The reason of the failure is unclear.', 'The reason for the failure is unclear.'],
  ['The answer of the question is simple.', 'The answer to the question is simple.'],
  ['The effect to the body is serious.', 'The effect on the body is serious.'],
  ['The impact in the economy is huge.', 'The impact on the economy is huge.'],
  ['She has a talent of painting.', 'She has a talent for painting.'],
  ['He has a passion of teaching.', 'He has a passion for teaching.'],
  ['The access of the building is restricted.', 'The access to the building is restricted.'],
];

const UNCHANGED: string[] = [
  'She has been working here since she was young.',
  'He is afraid of dogs.',
  'He is scared of dogs.',
  'One of my friends lives in Paris.',
  'Other people arrived.',
  'The whole class was quiet.',
  'He is an NBA player.',
  'There is a problem.',
  'She is used to waking up early.',
  'He insisted on paying.',
  'He postponed leaving.',
  'He bought two loaves of bread.',
  'She has three sisters-in-law.',
  'We have too many assignments.',
  'She has much money.',
  'He is intelligent enough to pass.',
  'She plays the piano.',
  'I go to work on foot.',
  'She goes home.',
  'The key to success is hard work.',
  'The reason for the failure is unclear.',
  'The room is full of people.',
  'He is accustomed to working late.',
  'Ten years is a long time.',
  'Mathematics is my favourite subject.',
  'The news is good.',
  'She is the taller of the two.',
  'There is too much water in the tank.',
  'I practice to improve my writing.',
];

test('broadened coverage families correct held-out sentences', () => {
  for (const [input, expected] of CASES) {
    const output = auto(input);
    assert.equal(output, expected, `input: ${input}`);
    const second = engine.process(output, { mode: 'autoApply' } as EngineConfig);
    assert.equal(second.hasChanged, false, `second pass changed: ${output}`);
    assert.equal(second.outputText, output, `second pass output drifted: ${output}`);
  }
});

test('broadened coverage families leave controls untouched', () => {
  for (const sentence of UNCHANGED) {
    assert.equal(auto(sentence), sentence, `control changed: ${sentence}`);
  }
});

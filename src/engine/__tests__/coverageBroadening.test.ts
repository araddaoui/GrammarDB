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
  ['I am in home now.', 'I am at home now.'],
  ['We stayed in home alone.', 'We stayed at home alone.'],
  ['I am not used to wake up early.', 'I am not used to waking up early.'],
  ["She isn't used to drive in the dark.", "She isn't used to driving in the dark."],
  ['They were not used to travel by train.', 'They were not used to travelling by train.'],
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
  // Missing progressive / perfect-progressive auxiliaries and frequency frames.
  ['She is work in a bank.', 'She is working in a bank.'],
  ['They are play outside.', 'They are playing outside.'],
  ['He has working here for years.', 'He has been working here for years.'],
  ['I was go to school when it started.', 'I was going to school when it started.'],
  ['He is always lose his keys.', 'He is always losing his keys.'],
  ['She is often forget her phone.', 'She is often forgetting her phone.'],
  // Modal perfect frames.
  ['They might had been late.', 'They might have been late.'],
  ['She could has helped.', 'She could have helped.'],
  ['The students must has finished.', 'The students must have finished.'],
  ['He may be have forgotten.', 'He may have forgotten.'],
  // Past-time modal frame.
  ['I must go to the bank yesterday.', 'I had to go to the bank yesterday.'],
  ['Last year I can swim.', 'Last year I could swim.'],
  // Future progressive and future perfect.
  ['At this time tomorrow I will travel to Tunis.', 'At this time tomorrow I will be travelling to Tunis.'],
  ['She will has done the work by Friday.', 'She will have done the work by Friday.'],
  // First-time, superlative + ever, and since frames.
  ['It is the first time I visit this city.', 'It is the first time I have visited this city.'],
  ['This is the best film I ever saw.', 'This is the best film I have ever seen.'],
  ['It is two years since I have seen him.', 'It is two years since I saw him.'],
  ['Since I was a child I live here.', 'Since I was a child I have lived here.'],
  // Multi-word future-time subordinator.
  ['Provided that you will come, we will start.', 'Provided that you come, we will start.'],
  // Purpose infinitive ("for study" -> "to study", "for improve" -> "to improve"),
  // and British "practise" complement.
  ['I came here for study English.', 'I came here to study English.'],
  ['I came here for studying English.', 'I came here to study English.'],
  ['He uses the tool for improve his writing.', 'He uses the tool to improve his writing.'],
  ['I came here for study English, and he uses the tool for improve his writing.', 'I came here to study English, and he uses the tool to improve his writing.'],
  ['He practises to speak daily.', 'He practises speaking daily.'],
  ['He denied to steal the money.', 'He denied stealing the money.'],
  // Prepositional "to" + gerund after contribute/commit.
  ['The programme contributes to improve results.', 'The programme contributes to improving results.'],
  ['It is committed to provide support.', 'It is committed to providing support.'],
  // Reduced passive relatives.
  ['The results obtaining from the survey were clear.', 'The results obtained from the survey were clear.'],
  ['The man arresting yesterday was released.', 'The man arrested yesterday was released.'],
  // Subject-auxiliary agreement in direct questions.
  ['Do he know the answer?', 'Does he know the answer?'],
  ['Does your parents live here?', 'Do your parents live here?'],
  ['Has the students finished?', 'Have the students finished?'],
  ['Have he arrived?', 'Has he arrived?'],
  ['Is they ready?', 'Are they ready?'],
  ['Are he coming?', 'Is he coming?'],
  // Question do-support takes the base verb.
  ['Did she called you?', 'Did she call you?'],
  ["Didn't he knew?", "Didn't he know?"],
  // Possessive whose vs. contraction who's.
  ["Whose coming tonight?", "Who's coming tonight?"],
  ["Who's turn is it?", 'Whose turn is it?'],
  // Correlative "no sooner ... than", negative inversion with irregular past.
  ['No sooner had we left when the phone rang.', 'No sooner had we left than the phone rang.'],
  ['Only then I understood the problem.', 'Only then did I understand the problem.'],
  ['Little he knew about it.', 'Little did he know about it.'],
  // Polarity-sensitive already / yet.
  ["She hasn't arrived already.", "She hasn't arrived yet."],
  ['I have yet finished the report.', 'I have already finished the report.'],
  // Nonrestrictive relatives with lexical past verbs.
  ['He failed the test, what surprised everyone.', 'He failed the test, which surprised everyone.'],
  ['She left early, that annoyed us.', 'She left early, which annoyed us.'],
  // Gerund complements after mind/imagine/keep/miss.
  ['Do you mind to open the window?', 'Do you mind opening the window?'],
  ["I can't imagine to live there.", "I can't imagine living there."],
  ['He keeps to say the same thing.', 'He keeps saying the same thing.'],
  ['She misses to see her family.', 'She misses seeing her family.'],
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
  'I am at home now.',
  'People live in home countries.',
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
  // Negative controls for the new frame families.
  'What we need to do is compare the effects.',
  'She is going to work by bus every day.',
  'I have yet to finish the report.',
  'He has working conditions and writing experience.',
  'She has writing experience.',
  'It is the first time I have visited this city.',
  'This is the best film I have ever seen.',
  'It is two years since I saw him.',
  'Since I was a child I lived here.',
  'She has not yet finished the report.',
  "She hasn't arrived yet, and I have already finished the report.",
  'Provided that you come, we will start.',
  'When I have finished, I will call you.',
  'He might have been late, and she could have helped.',
  'Only then did I understand the problem, and little did he know about it.',
  "Did she call you, and didn't he know?",
  'Does he know the answer, and do your parents live here?',
  'Hardly had he arrived when it started raining, and no sooner had we left than the phone rang.',
  "Whose turn is it, and who's coming tonight?",
  'She is working in a bank, and they are playing outside.',
  'He is always losing his keys, and she is often forgetting her phone.',
  'He has been working here for years.',
  'The results obtained from the survey were clear.',
  'The man arrested yesterday was released.',
  'I came here to study English, and he uses the tool for improving his writing.',
  'The tool is for improving his writing.',
  'The students must have finished, and he may have forgotten.',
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

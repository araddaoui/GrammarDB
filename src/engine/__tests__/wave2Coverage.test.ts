import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig } from '../types';

const engine = new IdiomOptimaEngine();
const autoConfig: EngineConfig = { mode: 'autoApply' };
const auto = (text: string): string => engine.process(text, autoConfig).outputText;

// Held-out Wave 2 sentences. Each pair exercises one valency or structural
// family; the restraint list pins grammatical controls that must remain
// untouched.
const CASES: Array<[string, string]> = [
  // VAL-TO-INF-GERUND-001
  ['They managed completing the task.', 'They managed to complete the task.'],
  ['He refused answering my question.', 'He refused to answer my question.'],
  ['The administration decided changing the examination dates.', 'The administration decided to change the examination dates.'],
  ['She offered helping us with the project.', 'She offered to help us with the project.'],
  ['The team agreed postponing the meeting.', 'The team agreed to postpone the meeting.'],
  ['He failed submitting the report on time.', 'He failed to submit the report on time.'],
  ['Students often find it difficult concentrating on complex tasks.', 'Students often find it difficult to concentrate on complex tasks.'],
  ['These technologies should be allowed replacing human judgment.', 'These technologies should be allowed to replace human judgment.'],
  ['Visitors are not permitted parking here.', 'Visitors are not permitted to park here.'],
  // VAL-OBJ-TO-INF-001
  ['The professor encouraged them not giving up.', 'The professor encouraged them not to give up.'],
  ['The teacher urged us writing more carefully.', 'The teacher urged us to write more carefully.'],
  ['She persuaded him not leaving early.', 'She persuaded him not to leave early.'],
  ['The manager advised the students submitting their reports early.', 'The manager advised the students to submit their reports early.'],
  ['They warned everyone not parking there.', 'They warned everyone not to park there.'],
  ['The manager asked everyone to expressing their opinions freely.', 'The manager asked everyone to express their opinions freely.'],
  ['The manager asked everyone not to expressing their opinions freely.', 'The manager asked everyone not to express their opinions freely.'],
  // VAL-TOO-TO-INF-001
  ['I was too busy to attending another conference.', 'I was too busy to attend another conference.'],
  ['He was too tired to finishing the work.', 'He was too tired to finish the work.'],
  ['The room was too small to holding the meeting.', 'The room was too small to hold the meeting.'],
  // VAL-INSIST-ON-GERUND-001
  ['Some of them insisted to collaborate with their classmates.', 'Some of them insisted on collaborating with their classmates.'],
  ['The researchers insisted to cooperate with the team.', 'The researchers insisted on cooperating with the team.'],
  ['She insisted to rely on official data.', 'She insisted on relying on official data.'],
  // PRON-WHOSE-REL-001
  ['The research center was part of an institution that its main objective is to promote international cooperation.', 'The research center was part of an institution whose main objective is to promote international cooperation.'],
  ['The company that its profits fell closed a factory.', 'The company whose profits fell closed a factory.'],
  // DET-DOUBLE-NEG-WITHOUT-001
  ['He left without informing nobody.', 'He left without informing anybody.'],
  ['She spoke without saying nothing.', 'She spoke without saying anything.'],
  ['They wandered without going nowhere.', 'They wandered without going anywhere.'],
  ['He finished without telling no one.', 'He finished without telling anyone.'],
  // EMBED-QUESTION-INVERSION-002
  ['One of them asked me where was I working before I joined the university.', 'One of them asked me where I was working before I joined the university.'],
  ['He asked me where was the laboratory.', 'He asked me where the laboratory was.'],
  ['They asked us why was the experiment delayed.', 'They asked us why the experiment was delayed.'],
  // Long-distance relative-clause agreement in a past-time frame
  ['Yesterday, I went to the university earlier than usual because I have an important meeting with a professor who teach several language courses.', 'Yesterday, I went to the university earlier than usual because I had an important meeting with a professor who teaches several language courses.'],
  ['Yesterday, a professor who teach several courses arrived.', 'Yesterday, a professor who teaches several courses arrived.'],
  // TNS-PAST-FRAME-HAVE-001
  ['Yesterday, I went to the university because I have an important meeting.', 'Yesterday, I went to the university because I had an important meeting.'],
  // TNS-RELATIVE-PAST-PERFECT-001
  ['When I arrived, the changes that have been made were obvious.', 'When I arrived, the changes that had been made were obvious.'],
  // TNS-REPORTED-PERFECT-001 (extended)
  ['Neither the professor nor his assistants were aware that the meeting has been postponed.', 'Neither the professor nor his assistants were aware that the meeting had been postponed.'],
  ['He said that the research findings have been published.', 'He said that the research findings had been published.'],
  // TNS-REPORTED-DONT-001
  ["He told me that he don't understand.", "He told me that he didn't understand."],
  ["He told me that he doesn't understand.", "He told me that he didn't understand."],
  // TNS-PAST-FRAME-PERFECT-001
  ['I left the university feeling that I have learned many useful things.', 'I left the university feeling that I had learned many useful things.'],
  // TNS-REPORTED-FUTURE-001 and TNS-TEMPORAL-WOULD-PAST-001
  ['The professor promised that he will send us the documents.', 'The professor promised that he would send us the documents.'],
  ['He promised that he would send the documents as soon as he would return.', 'He promised that he would send the documents as soon as he returned.'],
  ['The professor promised that he will send us the documents as soon as he would return to his office.', 'The professor promised that he would send us the documents as soon as he returned to his office.'],
];

const UNCHANGED: string[] = [
  // VAL-TO-INF-GERUND-001 controls
  'They managed to complete the task.',
  'Students often find it difficult to concentrate on complex tasks.',
  'She manages accounting.',
  'He enjoys swimming.',
  'The film is boring.',
  'This shirt needs washing.',
  'I stopped smoking.',
  'He hopes reading helps.',
  'The library allows borrowing up to five books.',
  'These technologies should be allowed to replace human judgment.',
  // VAL-OBJ-TO-INF-001 controls
  'The professor encouraged them not to give up.',
  'The manager asked everyone to express their opinions freely.',
  'The manager asked everyone not to express their opinions freely.',
  'Participants are encouraged to ask questions.',
  'I saw him running.',
  'She made him rewrite the report.',
  'He let them leave early.',
  'We heard her singing.',
  // VAL-TOO-TO-INF-001 controls
  'I was too busy to attend another conference.',
  'The room was too small for the meeting.',
  'The meeting was too important to miss.',
  // VAL-INSIST-ON-GERUND-001 controls
  'Some of them insisted on collaborating with their classmates.',
  'He insisted on paying.',
  // PRON-WHOSE-REL-001 controls
  'He said that its main objective is to promote cooperation.',
  'The fact that its main objective is to promote cooperation is important.',
  'The research center was part of an institution whose main objective is to promote international cooperation.',
  // DET-DOUBLE-NEG-WITHOUT-001 controls
  'He left without informing anybody.',
  'She spoke without saying anything.',
  'He finished without telling anyone.',
  'He went without saying goodbye.',
  // EMBED-QUESTION-INVERSION-002 controls
  'One of them asked me where I was working before I joined the university.',
  'He asked me where the laboratory was.',
  'Where was I working before I joined the university?',
  // Past-time agreement controls
  'Yesterday, the team conducted the survey.',
  'Yesterday, the professor who teaches several courses arrived.',
  // P2 tense and backshift controls
  'I have to study every day.',
  'Yesterday, I went to the university because I had an important meeting.',
  'The changes that have been made are significant.',
  'He is aware that the meeting has been postponed.',
  "He says that he doesn't understand.",
  'I feel that I have learned many useful things.',
  'The professor promises that he will send us the documents.',
  'He will send the documents as soon as he returns.',
  'He promised that he would send the documents as soon as he returned.',
];

test('Wave 2 valency and structural families correct held-out errors', () => {
  for (const [input, expected] of CASES) {
    const output = auto(input);
    assert.equal(output, expected, `input: ${input}`);
    const second = engine.process(output, autoConfig);
    assert.equal(second.hasChanged, false, `second pass changed: ${output}`);
    assert.equal(second.outputText, output, `second pass output drifted: ${output}`);
  }
});

test('Wave 2 valency and structural families leave controls untouched', () => {
  for (const sentence of UNCHANGED) {
    assert.equal(auto(sentence), sentence, `control changed: ${sentence}`);
  }
});

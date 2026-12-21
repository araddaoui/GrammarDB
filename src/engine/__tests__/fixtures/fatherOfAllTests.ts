/**
 * "Father of all tests" stress fixture.
 *
 * A held-out generative corpus: each row is a fresh surface realization of a
 * deterministic grammar family, deliberately not copied from the rule
 * metadata examples. The suite that consumes this fixture checks four things
 * at once:
 *
 *   1. golden direction   source -> target under auto-apply
 *   2. precision          target -> target with zero applied edits
 *   3. idempotence        a second full pass changes nothing
 *   4. attribution        representative edits carry the intended rule id
 *
 * Extra controls are lookalikes that must survive untouched, including
 * dialect-valid and notional agreement sentences.
 */

export interface FatherCase {
  id: string;
  source: string;
  target: string;
}

const ROWS: Array<[string, string]> = [
  // articles / determiners
  ['She gave me a good news.', 'She gave me good news.'],
  ['They shared an important news with us.', 'They shared important news with us.'],
  ['A little apples are on the table.', 'A few apples are on the table.'],
  ['A little students were absent.', 'A few students were absent.'],
  ['A little mistakes were found in the draft.', 'A few mistakes were found in the draft.'],
  ['Fewer water is needed for the experiment.', 'Less water is needed for the experiment.'],
  ['Fewer information was released.', 'Less information was released.'],
  // irregular plurals / scales
  ['The bacterias are harmful.', 'The bacteria are harmful.'],
  ['These analysises are detailed.', 'These analyses are detailed.'],
  ['The datas are reliable.', 'The data are reliable.'],
  ['The medias are biased.', 'The media are biased.'],
  ['Three thousands people attended.', 'Three thousand people attended.'],
  ['Two dozens eggs are enough.', 'Two dozen eggs are enough.'],
  ['Five millions dollars were spent.', 'Five million dollars were spent.'],
  // prepositions
  ['It depends in the weather.', 'It depends on the weather.'],
  ['We depended in their help.', 'We depended on their help.'],
  ['Children are fond with sweets.', 'Children are fond of sweets.'],
  ['She is keen in photography.', 'She is keen on photography.'],
  ['He is proud on his work.', 'He is proud of his work.'],
  ['She is ashamed with her mistake.', 'She is ashamed of her mistake.'],
  ['He is jealous from his brother.', 'He is jealous of his brother.'],
  ['She is angry on her friend.', 'She is angry with her friend.'],
  ['He is worried of the result.', 'He is worried about the result.'],
  ['He listens music every day.', 'He listens to music every day.'],
  ['She listened the radio.', 'She listened to the radio.'],
  ['We waited them at the gate.', 'We waited for them at the gate.'],
  ['She is waiting him outside.', 'She is waiting for him outside.'],
  ['I replied him.', 'I replied to him.'],
  ['She replies us politely.', 'She replies to us politely.'],
  ['They reached to the airport.', 'They reached the airport.'],
  ['She graduated on 2015.', 'She graduated in 2015.'],
  ['It happened on 1999.', 'It happened in 1999.'],
  ['We met in March 3.', 'We met on March 3.'],
  ['He arrived in December 25.', 'He arrived on December 25.'],
  // punctuation
  ['She was tired; so she went home.', 'She was tired, so she went home.'],
  ['It rained; and we stayed inside.', 'It rained, and we stayed inside.'],
  // word forms / confusables
  ['He is a success businesswoman.', 'He is a successful businesswoman.'],
  ['It is really beauty.', 'It is really beautiful.'],
  ['The important of the plan is clear.', 'The importance of the plan is clear.'],
  ['The strong of the bridge surprised us.', 'The strength of the bridge surprised us.'],
  ['Her responsible is clear.', 'Her responsibility is clear.'],
  ['Their responsible was obvious.', 'Their responsibility was obvious.'],
  ['The book was bored.', 'The book was boring.'],
  ['The show is confused.', 'The show is confusing.'],
  ['The game was disappointed.', 'The game was disappointing.'],
  ['He is confusing by the instructions.', 'He is confused by the instructions.'],
  ['They are surprising at the result.', 'They are surprised at the result.'],
  ['The economic is improving.', 'The economy is improving.'],
  ['The economic was weak.', 'The economy was weak.'],
  ['The medicine student is here.', 'The medical student is here.'],
  ['The economy growth is steady.', 'The economic growth is steady.'],
  ['The politics situation is complex.', 'The political situation is complex.'],
  ['The logic conclusion was wrong.', 'The logical conclusion was wrong.'],
  // possessives / pronouns
  ["The book is her's.", 'The book is hers.'],
  ["The car is our's.", 'The car is ours.'],
  ["The house is their's.", 'The house is theirs.'],
  ["The pen is your's.", 'The pen is yours.'],
  ["The decision is his's.", 'The decision is his.'],
  ["The victory is mine's.", 'The victory is mine.'],
  ["The bird injured it's wings.", 'The bird injured its wings.'],
  ["The company changed it's name.", 'The company changed its name.'],
  ["The car lost it's wheels.", 'The car lost its wheels.'],
  ['We taught ourself to code.', 'We taught ourselves to code.'],
  ["I met three friend's parents.", "I met three friends' parents."],
  ["I met three friend's.", 'I met three friends.'],
  ["Many teacher's work here.", 'Many teachers work here.'],
  ['The teachers books are new.', "The teachers' books are new."],
  ['The students pens are cheap.', "The students' pens are cheap."],
  ['Him and me went.', 'He and I went.'],
  ['Me and her left.', 'She and I left.'],
  ['Either you or me will go.', 'Either you or I will go.'],
  ['Neither she nor me knew.', 'Neither she nor I knew.'],
  // word order
  ['They usually are late.', 'They are usually late.'],
  ['She never is late.', 'She is never late.'],
  ['He rarely was absent.', 'He was rarely absent.'],
  ['She speaks very well French.', 'She speaks very good French.'],
  ['She loves very much her job.', 'She loves her job very much.'],
  ['They enjoyed very much the trip.', 'They enjoyed the trip very much.'],
  ['The box is enough big.', 'The box is big enough.'],
  ['They are enough old.', 'They are old enough.'],
  ['She is too young enough.', 'She is too young.'],
  ['The rope is not enough strong.', 'The rope is not strong enough.'],
  ['He is as strong than his brother.', 'He is as strong as his brother.'],
  ['They prefer tea than coffee.', 'They prefer tea to coffee.'],
  ['The copy is the same like the original.', 'The copy is the same as the original.'],
  ['The more you practice, more confident you become.', 'The more you practice, the more confident you become.'],
  ['It was such cold that we stayed inside.', 'It was so cold that we stayed inside.'],
  ['The test was too hard that nobody passed.', 'The test was so hard that nobody passed.'],
  ['How wonderful idea!', 'What a wonderful idea!'],
  // parallelism / agreement
  ['He enjoys swimming, running, and to cycle.', 'He enjoys swimming, running, and cycling.'],
  ['Either the teachers or the principal are responsible.', 'Either the teachers or the principal is responsible.'],
  ['Two and a half years are enough.', 'Two and a half years is enough.'],
  ['Three and a half miles are long.', 'Three and a half miles is long.'],
  // spelling / confusables
  ['Becuase it rained, we stayed home.', 'Because it rained, we stayed home.'],
  ['I recomend this book.', 'I recommend this book.'],
  ['He was embarassed.', 'He was embarrassed.'],
  ['The threshhold is low.', 'The threshold is low.'],
  ['Useing a pen is easy.', 'Using a pen is easy.'],
  ['Wich book do you want?', 'Which book do you want?'],
  ['It was than clear.', 'It was then clear.'],
  ['I advice you to rest.', 'I advise you to rest.'],
  ['The library is quite.', 'The library is quiet.'],
  ['This whether is strange.', 'This weather is strange.'],
  ["You're car is new.", 'Your car is new.'],
  ["You're teacher is kind.", 'Your teacher is kind.'],
  ['She past the test.', 'She passed the test.'],
  ['He past his driving test.', 'He passed his driving test.'],
  ['She gave me a peace of advice.', 'She gave me a piece of advice.'],
  ['I booked a plain ticket.', 'I booked a plane ticket.'],
  ['My break failed.', 'My brake failed.'],
  ['He took a deep breathe.', 'He took a deep breath.'],
  ['Try to breath slowly.', 'Try to breathe slowly.'],
  // tense / modals / conditionals
  ['We are able to finishing early.', 'We are able to finish early.'],
  ['She is unable to attending the meeting.', 'She is unable to attend the meeting.'],
  ['If they would arrive early, we would start.', 'If they arrived early, we would start.'],
  ['If she would study, she would pass.', 'If she studied, she would pass.'],
  ["Unless he doesn't study, he will fail.", 'Unless he studies, he will fail.'],
  ["Unless they don't leave, we will be late.", 'Unless they leave, we will be late.'],
  ['If she saw him, she would have told us.', 'If she had seen him, she would have told us.'],
  ['If we knew the truth, we would have acted.', 'If we had known the truth, we would have acted.'],
  ['When they arrived, she has left.', 'When they arrived, she had left.'],
  ['When we arrived, she has gone.', 'When we arrived, she had gone.'],
  ['By next month, they will finished the project.', 'By next month, they will have finished the project.'],
  ['By 2030, she will completed the work.', 'By 2030, she will have completed the work.'],
  ['He is knowing the answer.', 'He knows the answer.'],
  ['They are understanding the problem.', 'They understand the problem.'],
  ['We are believing his story.', 'We believe his story.'],
  ['She has been knowing the truth for years.', 'She has known the truth for years.'],
  ['They have been believing the rumor.', 'They have believed the rumor.'],
  ['We have been to London last year.', 'We went to London last year.'],
  ['They have been to Japan two years ago.', 'They went to Japan two years ago.'],
  ['Moreover the results were consistent.', 'Moreover, the results were consistent.'],
  ['In addition we need more data.', 'In addition, we need more data.'],
  ['Therefore the plan failed.', 'Therefore, the plan failed.'],
];

export const FATHER_CASES: FatherCase[] = ROWS.map(([source, target], index) => ({
  id: `father-${String(index + 1).padStart(3, '0')}`,
  source,
  target,
}));

/** Representative edits with the rule that must own the attribution. */
export const FATHER_ATTRIBUTION: Array<[source: string, ruleId: string]> = [
  ['A little books are here.', 'DET-FEW-LITTLE-COUNT-001'],
  ['Fewer money is available.', 'DET-FEWER-LESS-001'],
  ['The bacterias are harmful.', 'NUM-IRREGULAR-PLURAL-002'],
  ["Many teacher's work here.", 'NUM-COUNT-POSSESSIVE-002'],
  ['Me and her left.', 'AGR-PRON-SUBJECT-COORD-004'],
  ['She listens music.', 'VAL-LISTEN-TO-001'],
  ['The film is bored.', 'WORD-PARTICIPLE-ADJ-EXT-001'],
  ['I am interesting in art.', 'WORD-PARTICIPLE-ADJ-EXT-002'],
  ['However I disagree.', 'PUN-INTRO-ADVERB-COMMA-001'],
  ['If I would know, I would tell you.', 'COND-IF-WOULD-BASE-001'],
  ['When I arrived, he has left.', 'TNS-PAST-PERFECT-WHEN-001'],
  ['She speaks very well French.', 'WORD-ORDER-VERY-WELL-001'],
  ['I have a good news.', 'ART-MASS-NEWS-001'],
  ['They shared an important news with us.', 'ART-MASS-NEWS-001'],
  ["The book is her's.", 'PRON-POSS-APOSTROPHE-001'],
  ['The students pens are cheap.', 'BC-MISSING-APOSTROPHE-002'],
];

/**
 * Lookalike controls and dialect/notional agreement sentences. None of these
 * may receive an applied edit.
 */
export const FATHER_EXTRA_CONTROLS: string[] = [
  // lookalike articles and quantifiers
  'The news agency reported the results.',
  'A news anchor joined the panel.',
  'The news is good.',
  'A little water is enough.',
  'A few books are here.',
  'Fewer books are available.',
  'Less money is available.',
  // irregular plurals and agreement
  'The bacteria are harmful.',
  'The criteria are clear.',
  'The analyses are detailed.',
  'The phenomena are unusual.',
  'The data are reliable.',
  'The media are biased.',
  'The police are investigating.',
  'Mathematics is difficult.',
  'Economics is complicated.',
  'The series is complete.',
  'The species are diverse.',
  'Ten years is a long time.',
  'Fifty dollars is a fair price.',
  'Two hours is enough.',
  'Three miles is a long walk.',
  // quantifier / scale controls
  'Two hundred people attended.',
  'Two dozen eggs are enough.',
  'Five million dollars were spent.',
  // preposition / valency controls
  'She is fond of sweets.',
  'He is keen on photography.',
  'She is proud of her work.',
  'He is ashamed of his behavior.',
  'She is jealous of him.',
  'She is angry with her friend.',
  'He is worried about the result.',
  'She listens to the radio.',
  'I replied to him.',
  'They reached the airport.',
  'I was born in 1990.',
  'We met on March 3.',
  'I like tea, but I prefer coffee.',
  // word form and word order controls
  'He is a successful businessman.',
  'The economy is improving.',
  'The scientific method is sound.',
  'The book is hers.',
  'The dog wagged its tail.',
  'We blamed ourselves.',
  'He is always late.',
  'He speaks very good English.',
  'I like this book very much.',
  'He is old enough.',
  'He is too old.',
  'He is not tall enough.',
  'She is as tall as him.',
  'I prefer coffee to tea.',
  'This is the same as that.',
  'The more you study, the more you learn.',
  'He is so tall that he can reach.',
  'What a beautiful day!',
  'She likes reading, writing, and painting.',
  'Either the students or the teacher is responsible.',
  'One and a half hours is enough.',
  // spelling and confusable controls
  'Which one do you want?',
  'Please advise me.',
  'The weather is nice.',
  "You're welcome.",
  'I passed the exam.',
  'I have two brothers.',
  'The students are here.',
  "The students' books are new.",
  'He and I went.',
  'My colleague and I submitted the report.',
  // tense, conditional and discourse controls
  'If I knew, I would tell you.',
  'When I arrived, he had left.',
  'I know the answer.',
  'He went to Paris last year.',
  'However, I disagree.',
  'The board suggested that he submit the report early.',
  'It is essential that every applicant submit a sample.',
  'The study suggests that exercise reduces cognitive decline.',
  'She asked to write the summary.',
  // dialect, notional agreement and institutional collectives
  'Fifty percent of the class are girls.',
  'The committee has reached its decision.',
  'The team works with software for analysis.',
  'If the sample were larger, we would detect the effect.',
  'There are many reasons, but the biggest one is that writers depend on tools.',
  'A number of participants have completed the survey.',
  'All of the participants have completed the survey.',
  'The manuscript comprises five sections, each of them has its own problems.',
  // predicate-adjective and adverb controls
  'You are always welcome.',
  'Good news is always welcome.',
  'The machine is always fit for purpose.',
  'The answer is always clear.',
  'The room is always quiet.',
  'The neighborhood is always safe.',
  'She is always careful.',
  'The test is sometimes slow.',
  'The findings are subject to review.',
  // protected-span controls
  'These results do not support the theory.',
  'The author wrote, "These results does not supports the theory."',
  'The author wrote, "The results does not supports the theory."',
];

/** Collocation edits are out of scope for auto-apply and stay suggestions. */
export interface FatherSuggestion {
  id: string;
  source: string;
  ruleId: string;
  replacement: string;
}

export const FATHER_SUGGESTIONS: FatherSuggestion[] = [
  {
    id: 'colloc-did-mistake',
    source: 'He did a mistake.',
    ruleId: 'COLLOC-LIGHTVERB-DO-MAKE-001',
    replacement: 'made a mistake',
  },
  {
    id: 'colloc-did-decision',
    source: 'He did a decision.',
    ruleId: 'COLLOC-LIGHTVERB-DO-MAKE-001',
    replacement: 'made a decision',
  },
];

/** Context-independent subset used to build the scale document. */
export const FATHER_SCALE_CASES: Array<[string, string]> = [
  ['I have a good news.', 'I have good news.'],
  ['A little books are here.', 'A few books are here.'],
  ['Fewer money is available.', 'Less money is available.'],
  ['The criterias are clear.', 'The criteria are clear.'],
  ['Two hundreds people came.', 'Two hundred people came.'],
  ['We depend in him.', 'We depend on him.'],
  ['She listens music.', 'She listens to music.'],
  ['He is a success businessman.', 'He is a successful businessman.'],
  ['The film is bored.', 'The film is boring.'],
  ['I am interesting in art.', 'I am interested in art.'],
  ["The book is mine's.", 'The book is mine.'],
  ['He always is late.', 'He is always late.'],
  ['She is as tall than him.', 'She is as tall as him.'],
  ['If I would know, I would tell you.', 'If I knew, I would tell you.'],
  ['When I arrived, he has left.', 'When I arrived, he had left.'],
  ['However I disagree.', 'However, I disagree.'],
];

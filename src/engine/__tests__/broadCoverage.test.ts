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

test('mass-noun articles are deleted only when the mass noun is the head', () => {
  assert.ok(
    replacements('The lab will provide a equipment.', 'ART-MASS-001').includes(
      'a equipment->equipment'
    )
  );
  // "software"/"data"/"research" are attributive here; the article belongs to
  // the following count noun and must not be deleted.
  assert.deepEqual(replacements('She is a software engineer.', 'ART-MASS-001'), []);
  assert.deepEqual(replacements('He is a data scientist.', 'ART-MASS-001'), []);
  assert.deepEqual(replacements('This is a research paper.', 'ART-MASS-001'), []);
  assert.deepEqual(replacements('They installed a software on the machine.', 'ART-MASS-001'), [
    'a ->',
    'a software->software',
  ]);
});

test('subject selection does not leak out of a relative clause', () => {
  assert.deepEqual(
    replacements('The man who I met him yesterday is my uncle.', 'BC-SVA-PLURAL-001'),
    []
  );
  assert.deepEqual(replacements('The man who I saw is my uncle.', 'BC-SVA-PLURAL-001'), []);
  assert.deepEqual(replacements('The dogs is barking loudly.', 'BC-SVA-PLURAL-001'), ['is->are']);
});

test('past-time frames do not trigger present-tense agreement', () => {
  assert.deepEqual(
    replacements('Last week, the team conduct a survey.', 'BC-SVA-SINGULAR-001'),
    []
  );
  assert.deepEqual(
    replacements('Last Monday, our department organize a meeting.', 'BC-SVA-SINGULAR-001'),
    []
  );
  assert.deepEqual(
    replacements('The team conduct a survey every week.', 'BC-SVA-SINGULAR-001'),
    ['conduct->conducts']
  );
});

test('weekday past-time adverbials select past tense in TNS-PAST-FRAME-001', () => {
  assert.deepEqual(
    replacements('Last Monday, our department organize a meeting.', 'TNS-PAST-FRAME-001'),
    ['organize->organized']
  );
  assert.deepEqual(
    replacements('Last Friday, the team submit a report.', 'TNS-PAST-FRAME-001'),
    ['submit->submitted']
  );
  assert.deepEqual(
    replacements('Every Monday, our department organizes a meeting.', 'TNS-PAST-FRAME-001'),
    []
  );
});

test('married with is corrected to married to', () => {
  assert.deepEqual(
    replacements('She is married with a software engineer.', 'BC-PREP-MARRIED-TO-001'),
    ['married with->married to']
  );
});

test('mass nouns reject false plurals', () => {
  assert.deepEqual(replacements('The musculatures grows.', 'BC-MASS-PLURAL-001'), ['musculatures->musculature']);
  assert.deepEqual(replacements('The musculature grows.', 'BC-MASS-PLURAL-001'), []);
});

test('plural subjects take plural verbs', () => {
  assert.deepEqual(replacements('Steroids renders the effect.', 'BC-SVA-PLURAL-001'), ['renders->render']);
  assert.deepEqual(replacements('Steroids render the effect.', 'BC-SVA-PLURAL-001'), []);
  assert.deepEqual(replacements('Others believes that the system is reliable.', 'BC-SVA-PLURAL-001'), [
    'believes->believe',
  ]);
  assert.deepEqual(replacements('Others believe that the system is reliable.', 'BC-SVA-PLURAL-001'), []);
  assert.deepEqual(
    replacements(
      'The study covers situations where ethical considerations plays a role.',
      'BC-SVA-PLURAL-001'
    ),
    ['plays->play']
  );
  assert.deepEqual(
    replacements(
      'The study covers situations where ethical considerations play a role.',
      'BC-SVA-PLURAL-001'
    ),
    []
  );
});

test('coordinated relative-clause predicates agree with the relative subject', () => {
  assert.deepEqual(
    replacements(
      'Employees are expected to communicate with colleagues who work in different countries and comes from different cultural backgrounds.',
      'BC-SVA-PLURAL-001'
    ),
    ['comes->come']
  );
  assert.deepEqual(
    replacements('Students who read books and write essays succeed.', 'BC-SVA-PLURAL-001'),
    []
  );
  assert.deepEqual(replacements('The studies collect data and reports.', 'BC-SVA-PLURAL-001'), []);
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

test('plural antecedents take a plural possessive pronoun', () => {
  const candidates = candidatesFor('Athletes should consult his doctor.', 'BC-PRON-AGR-001');
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].replacement, 'their');
  // A singular antecedent keeps the singular possessive.
  assert.deepEqual(candidatesFor('An athlete should consult his doctor.', 'BC-PRON-AGR-001'), []);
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

test('standard spellings and confusables are normalised', () => {
  assert.deepEqual(replacements('Open AI released a model.', 'BC-SPELL-OPENAI-001'), ['Open AI->OpenAI']);
  assert.deepEqual(replacements('OpenAI released a model.', 'BC-SPELL-OPENAI-001'), []);
  assert.deepEqual(replacements('Body builders train daily.', 'BC-SPELL-BODYBUILDER-001'), [
    'Body builders->Bodybuilders',
  ]);
  assert.deepEqual(replacements('The patient reported imaginary faculties.', 'BC-WORD-IMAGINATIVE-001'), [
    'imaginary->imaginative',
  ]);
  assert.deepEqual(replacements('The patient reported imaginative faculties.', 'BC-WORD-IMAGINATIVE-001'), []);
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

// --- Phase 1 families -------------------------------------------------------

test('infinitival to takes the base verb, prepositional to takes the gerund', () => {
  assert.deepEqual(replacements('They have to expressing it clearly.', 'TNS-TO-INF-001'), [
    'have to expressing->have to express',
  ]);
  assert.deepEqual(replacements('They have to express it clearly.', 'TNS-TO-INF-001'), []);
  assert.deepEqual(replacements('The instructions are easy to follows.', 'TNS-TO-INF-001'), [
    'follows->follow',
  ]);
  assert.deepEqual(
    replacements('It is difficult for participants to understands the task.', 'TNS-TO-INF-001'),
    ['understands->understand']
  );
  assert.deepEqual(
    replacements(
      'They must work together in order to ensuring progress.',
      'TNS-TO-INF-001'
    ),
    ['order to ensuring->order to ensure']
  );
  assert.deepEqual(
    replacements('They must work together in order to ensure progress.', 'TNS-TO-INF-001'),
    []
  );
  assert.deepEqual(replacements('The teacher gave the books to students.', 'TNS-TO-INF-001'), []);
  assert.deepEqual(replacements('I am not used to waking up early.', 'TNS-TO-INF-001'), []);
  assert.deepEqual(replacements("She isn't used to driving in the dark.", 'TNS-TO-INF-001'), []);
  assert.deepEqual(replacements('I look forward to meet you.', 'PREP-TO-GERUND-001'), [
    'look forward to meet->look forward to meeting',
  ]);
  assert.deepEqual(replacements('I look forward to meeting you.', 'PREP-TO-GERUND-001'), []);
});

test('auxiliaries take the base verb', () => {
  assert.deepEqual(replacements('These results do not supports the theory.', 'TNS-AUX-BASE-001'), [
    'do not supports->do not support',
  ]);
  assert.deepEqual(replacements('These results do not support the theory.', 'TNS-AUX-BASE-001'), []);
});

test('do-support takes the base verb, including regular past forms', () => {
  assert.deepEqual(
    replacements(
      'The researchers did not examined the samples.',
      'TNS-DO-SUPPORT-BASE-001'
    ),
    ['did not examined->did not examine']
  );
  assert.deepEqual(
    replacements('The researchers did not examine the samples.', 'TNS-DO-SUPPORT-BASE-001'),
    []
  );
  assert.deepEqual(replacements('They did not need more time.', 'TNS-DO-SUPPORT-BASE-001'), []);
  assert.deepEqual(replacements('They did not feed the animals.', 'TNS-DO-SUPPORT-BASE-001'), []);
});

test('future time clauses take the present tense, including the copula', () => {
  assert.deepEqual(
    replacements(
      'Unless appropriate measures will be taken, the benefits might not be shared.',
      'TNS-FUTURE-TIME-CLAUSE-001'
    ),
    ['will be->are']
  );
  assert.deepEqual(
    replacements(
      'Unless appropriate measures are taken, the benefits might not be shared.',
      'TNS-FUTURE-TIME-CLAUSE-001'
    ),
    []
  );
});

test('hypothetical conditionals use past simple and would', () => {
  assert.deepEqual(
    replacements(
      'If a researcher would have access, the paper would improve.',
      'COND-IF-WOULD-HAVE-001'
    ),
    ['If a researcher would have->If a researcher had']
  );
  assert.deepEqual(
    replacements(
      'If a researcher had access, the paper will improve.',
      'COND-APODOSIS-WILL-001'
    ),
    ['will->would']
  );
  assert.deepEqual(
    replacements('If a researcher has access, the paper will improve.', 'COND-APODOSIS-WILL-001'),
    []
  );
});

test('likely/able take a passive infinitive', () => {
  assert.deepEqual(replacements('It will be more likely accepted.', 'VAL-LIKELY-001'), [
    'likely accepted->likely to be accepted',
  ]);
  assert.deepEqual(replacements('It will be more likely to be accepted.', 'VAL-LIKELY-001'), []);
});

test('negative concord is repaired', () => {
  assert.deepEqual(replacements("She doesn't never submit.", 'BC-DOUBLE-NEG-001'), [
    "doesn't never->doesn't ever",
  ]);
  assert.deepEqual(replacements('She does not ever submit.', 'BC-DOUBLE-NEG-001'), []);
  assert.deepEqual(replacements("He can't hardly wait.", 'BC-DOUBLE-NEG-002'), [
    "can't hardly->can hardly",
  ]);
});

test('reporting verb valency frames', () => {
  assert.deepEqual(replacements('She said me to read aloud.', 'VAL-SAY-TELL-001'), [
    'said me->told me',
  ]);
  assert.deepEqual(replacements('She told me to read aloud.', 'VAL-SAY-TELL-001'), []);
  assert.deepEqual(replacements('She suggested me to repeat it.', 'VAL-SUGGEST-TO-001'), [
    'suggested me to repeat->suggested that I repeat',
  ]);
  assert.deepEqual(replacements('She suggested that I repeat it.', 'VAL-SUGGEST-TO-001'), []);
  assert.deepEqual(replacements('He asked me that whether I could attend.', 'VAL-ASK-WHETHER-001'), [
    'asked me that whether->asked me whether',
  ]);
  assert.deepEqual(replacements('She enjoys to read novels.', 'VAL-GERUND-001'), [
    'enjoys to read->enjoys reading',
  ]);
});

test('lexical preposition frames', () => {
  assert.deepEqual(replacements('They are interested on the topic.', 'BC-PREP-INTERESTED-IN-001'), [
    'interested on->interested in',
  ]);
  assert.deepEqual(replacements('They arrive to a conclusion.', 'BC-PREP-ARRIVE-AT-001'), [
    'arrive to->arrive at',
  ]);
  assert.deepEqual(replacements('She is capable to lead.', 'BC-PREP-CAPABLE-OF-001'), [
    'capable to->capable of',
  ]);
  assert.deepEqual(replacements('They are interested in the topic.', 'BC-PREP-INTERESTED-IN-001'), []);
});

test('quantifiers, expletives, comparatives and articles', () => {
  assert.deepEqual(replacements('There was little errors.', 'DET-FEW-LITTLE-001'), [
    'little errors->few errors',
  ]);
  assert.deepEqual(replacements('There is little water left.', 'DET-FEW-LITTLE-001'), []);
  assert.deepEqual(replacements('There is several kinds of error.', 'AGR-THERE-EXPL-001'), [
    'is->are',
  ]);
  assert.deepEqual(
    replacements('There remains many questions about the new policy.', 'AGR-THERE-EXPL-001'),
    ['remains->remain']
  );
  assert.deepEqual(
    replacements('There remain many questions about the new policy.', 'AGR-THERE-EXPL-001'),
    []
  );
  assert.deepEqual(
    replacements('There remains little evidence for the claim.', 'AGR-THERE-EXPL-001'),
    []
  );
  assert.deepEqual(replacements('It is the most biggest house.', 'DET-DOUBLE-COMP-001'), [
    'most biggest->biggest',
  ]);
  assert.deepEqual(replacements('It is less accurate then it claims.', 'DET-THAN-001'), [
    'then->than',
  ]);
  assert.deepEqual(replacements('It is not as quicker as demand.', 'DET-AS-COMPARATIVE-001'), [
    'as quicker as->as quickly as',
  ]);
  assert.deepEqual(replacements('This is a editor.', 'ART-A-AN-001'), ['a->an']);
  assert.deepEqual(replacements('This is an editor.', 'ART-A-AN-001'), []);
  assert.deepEqual(replacements('This is a university.', 'ART-A-AN-001'), []);
});

test('pronoun case and relative pronoun selection', () => {
  assert.deepEqual(replacements('Whom do you think wrote it?', 'AGR-PRON-CASE-001'), ['Whom->Who']);
  assert.deepEqual(replacements('Whom did you ask?', 'AGR-PRON-CASE-001'), []);
  assert.deepEqual(replacements('It was a revelation who changed me.', 'REL-PRON-THING-001'), [
    'revelation who->revelation that',
  ]);
  assert.deepEqual(replacements('It was the author who changed me.', 'REL-PRON-THING-001'), []);
});

test('collective nouns take singular pronouns', () => {
  assert.deepEqual(replacements('The committee reached their decision.', 'AGR-COLLECTIVE-PRON-001'), [
    'their->its',
  ]);
  assert.deepEqual(replacements('The committee reached its decision.', 'AGR-COLLECTIVE-PRON-001'), []);
});

test('possessive families', () => {
  assert.deepEqual(replacements('The childrens books were here.', 'WORD-POSS-IRREGULAR-001'), [
    "childrens->children's",
  ]);
  assert.deepEqual(replacements('It was on the teacher desk.', 'WORD-POSS-COMPOUND-002'), [
    "teacher desk->teacher's desk",
  ]);
  assert.deepEqual(replacements("It was on the teacher's desk.", 'WORD-POSS-COMPOUND-002'), []);
});

test('sentence-structure families', () => {
  assert.deepEqual(replacements('The reason is because it broke.', 'SYN-REASON-BECAUSE-001'), [
    'reason is because->reason is that',
  ]);
  assert.deepEqual(replacements('The study was long, it took three years.', 'SYN-COMMA-SPLICE-001'), [
    ',->;',
  ]);
  assert.deepEqual(replacements('It rained. Which surprised everyone.', 'SYN-FRAGMENT-REL-001'), [
    '. Which surprised everyone.->, which surprised everyone.',
  ]);
  assert.deepEqual(replacements('Really? Which surprised everyone.', 'SYN-FRAGMENT-REL-001'), []);
  assert.deepEqual(replacements('It rained. Which surprised everyone.', 'SYN-FRAGMENT-001'), []);
  assert.deepEqual(
    replacements(
      'The participants were asked to read the text, to answer the questions, and then they should write a summary.',
      'SYN-PARALLEL-LIST-001'
    ),
    ['and then they should write->and then to write']
  );
  assert.deepEqual(
    replacements('He is not only a skilled linguist but also teaches.', 'SYN-PARALLEL-NOT-ONLY-001'),
    []
  );
  assert.deepEqual(
    replacements('Not only he is a linguist.', 'SYN-PARALLEL-NOT-ONLY-001'),
    ['Not only he is->Not only is he']
  );
  assert.deepEqual(
    replacements('Walking through the corridor, the lecture began without me.', 'SYN-DANG-GERUND-001'),
    [
      'Walking through the corridor, the lecture began without me.->When I walked through the corridor, the lecture began without me.',
    ]
  );
  assert.deepEqual(
    replacements('Walking through the corridor, I missed the lecture.', 'SYN-DANG-GERUND-001'),
    []
  );
  // "my attention" is not an agent cue; inferring an agent here would rewrite
  // a sentence whose original agent is simply unspecified.
  assert.deepEqual(
    replacements(
      'Walking through the corridor, the paintings caught my attention.',
      'SYN-DANG-GERUND-001'
    ),
    []
  );
});

test('quoted text is never corrected', () => {
  const text = 'She said, "These results do not supports the theory."';
  const quoteStart = text.indexOf('"');
  const candidates = analyzeBroadCoverage(text, [
    { start: quoteStart, end: text.length, kind: 'quotation' },
  ]);
  assert.equal(candidates.length, 0);
});

test('phase 1 families leave ambiguous homographs and idioms alone', () => {
  const texts = [
    'I have no idea what happened.',
    'They have little children at home.',
    'The committee objected to change.',
    'Prior to change, the team met.',
    'According to plan, we started.',
    'We did studies of the effect.',
    'I practice to improve my writing.',
    'She is used to working late.',
    'The book which the committee gave to the students were long.',
  ];
  for (const text of texts) {
    const candidates = analyzeBroadCoverage(text, []).filter((candidate) =>
      /^(?:TNS|VAL|DET|BC-DOUBLE|PREP-TO)/.test(candidate.ruleId)
    );
    assert.deepEqual(
      candidates.map((candidate) => `${candidate.ruleId}:${candidate.original}`),
      []
    );
  }
});

test('"little" before a count plural is only a low-confidence suggestion outside the expletive', () => {
  const [candidate] = candidatesFor('They have little errors.', 'DET-FEW-LITTLE-001');
  assert.ok(candidate);
  assert.ok(candidate.confidence < 0.95);
});

test('kind-of relative clauses agree with the quantified head', () => {
  assert.deepEqual(
    replacements('There are several kinds of error that appears again.', 'AGR-REL-KIND-001'),
    ['kinds of error that appears->kinds of error that appear']
  );
  assert.deepEqual(
    replacements('There are several kinds of error that is common.', 'AGR-REL-KIND-001'),
    ['kinds of error that is->kinds of error that are']
  );
  assert.deepEqual(
    replacements('There are several kinds of error that was common.', 'AGR-REL-KIND-001'),
    ['kinds of error that was->kinds of error that were']
  );
  assert.deepEqual(
    replacements('There is a kind of error that appears again.', 'AGR-REL-KIND-001'),
    []
  );
  assert.deepEqual(
    replacements('There is a kind of error that appear again.', 'AGR-REL-KIND-001'),
    ['kind of error that appear->kind of error that appears']
  );
  assert.deepEqual(
    replacements('There is a kind of error that are common.', 'AGR-REL-KIND-001'),
    ['kind of error that are->kind of error that is']
  );
  assert.deepEqual(
    replacements('There is a kind of error that were common.', 'AGR-REL-KIND-001'),
    ['kind of error that were->kind of error that was']
  );
});

test('mid-sentence capitalization is lowered after a comma + coordinator', () => {
  assert.deepEqual(
    replacements('There were errors, but The number was small.', 'PUN-CAP-MID-001'),
    ['The->the']
  );
  assert.deepEqual(
    replacements('There were errors, but the number was small.', 'PUN-CAP-MID-001'),
    []
  );
  assert.deepEqual(
    replacements('There were errors, but The Beatles were popular.', 'PUN-CAP-MID-001'),
    []
  );
});

test('institutional antecedents take which, without touching people', () => {
  assert.deepEqual(
    replacements('The committee, who met on Tuesday, has decided.', 'REL-PRON-COLLECTIVE-001'),
    ['committee, who->committee, which']
  );
  assert.deepEqual(
    replacements('The author, who met on Tuesday, has decided.', 'REL-PRON-COLLECTIVE-001'),
    []
  );
});

test('kind-relative agreement owns the verb inside "kind of X that"', () => {
  // The general SVA rule must not re-analyse "error" and reverse the kind fix.
  assert.deepEqual(
    replacements('There are several kinds of error that appears again.', 'BC-SVA-SINGULAR-001'),
    []
  );
  assert.deepEqual(
    replacements('There are several kinds of error that appears again.', 'AGR-REL-KIND-001'),
    ['kinds of error that appears->kinds of error that appear']
  );
});

test('human collectives stay dialect-neutral suggestions', () => {
  const who = candidatesFor('The family, who met on Tuesday, has decided.', 'REL-PRON-COLLECTIVE-001');
  assert.deepEqual(
    who.map((c) => [c.replacement, c.confidence]),
    [['family, which', 0.9]]
  );
  const their = candidatesFor('The family has not yet reached their decision.', 'AGR-COLLECTIVE-PRON-001');
  assert.deepEqual(
    their.map((c) => [c.replacement, c.confidence]),
    [['its', 0.88]]
  );
});

test('comma splices are not declared for introductory phrases or parentheticals', () => {
  assert.deepEqual(
    replacements('First, they must master the field, and second, they have to express it.', 'SYN-COMMA-SPLICE-001'),
    []
  );
  assert.deepEqual(
    replacements('The theory, it is argued, was long.', 'SYN-COMMA-SPLICE-001'),
    []
  );
  assert.deepEqual(
    replacements('When the rain stopped, it began.', 'SYN-COMMA-SPLICE-001'),
    []
  );
  assert.deepEqual(
    replacements('After the war, it began.', 'SYN-COMMA-SPLICE-001'),
    []
  );
  assert.deepEqual(
    replacements('In the morning, it began.', 'SYN-COMMA-SPLICE-001'),
    []
  );
  assert.deepEqual(
    replacements('The study was long, it took three years.', 'SYN-COMMA-SPLICE-001'),
    [',->;']
  );
});

test('British-English stress pass: modal, participle and irregular-past guards', () => {
  // "ought" is a modal: it never takes third-person -s and is never past-framed.
  assert.deepEqual(replacements('He ought to arrives soon.', 'BC-SVA-SINGULAR-001'), []);
  assert.deepEqual(replacements('He ought to arrives soon.', 'TNS-PAST-FRAME-001'), []);
  // A progressive "-ing" complement is never a base-form passive error.
  assert.deepEqual(
    replacements('She is going to work by bus every day.', 'SYN-PASSIVE-BASE-001'),
    []
  );
  // Doubled-consonant overregularizations map to the irregular past.
  assert.deepEqual(replacements('They runned.', 'TNS-IRREG-OVERREG-001'), ['runned->ran']);
  assert.deepEqual(replacements('They swimmed.', 'TNS-IRREG-OVERREG-001'), ['swimmed->swam']);
  // A noun the tagger misreads as a verb is never past-framed into a non-word.
  assert.deepEqual(
    replacements('She taught us grammar last year.', 'TNS-PAST-FRAME-001'),
    []
  );
  // Legitimate past-frame corrections still fire.
  assert.deepEqual(
    replacements('Last week, the team conduct a survey.', 'TNS-PAST-FRAME-001'),
    ['conduct->conducted']
  );
  assert.deepEqual(replacements('Yesterday I go to the library.', 'TNS-PAST-FRAME-001'), ['go->went']);
});

test('Cambridge irregular-verb completion: new verbs correct, ambiguous bases restrained', () => {
  // Newly integrated irregulars are overregularized correctly.
  assert.deepEqual(replacements('He creeped into the room.', 'TNS-IRREG-OVERREG-001'), ['creeped->crept']);
  assert.deepEqual(replacements('She shrinked away.', 'TNS-IRREG-OVERREG-001'), ['shrinked->shrank']);
  assert.deepEqual(replacements('He swinged the ball.', 'TNS-IRREG-OVERREG-001'), ['swinged->swung']);
  assert.deepEqual(replacements('She weeped loudly.', 'TNS-IRREG-OVERREG-001'), ['weeped->wept']);
  // Perfect auxiliaries take the new irregular participles.
  assert.deepEqual(
    replacements('He has shrank away.', 'TNS-AUX-PARTICIPLE-001'),
    ['has shrank->has shrunk']
  );
  // Bases whose "-ed" form is itself a real word are never past-framed or
  // overregularized: broadcast/kneel/light keep their attested -ed forms.
  assert.deepEqual(replacements('He broadcasted the news.', 'TNS-IRREG-OVERREG-001'), []);
  assert.deepEqual(replacements('She kneeled down.', 'TNS-IRREG-OVERREG-001'), []);
  assert.deepEqual(replacements('He lighted the candle.', 'TNS-IRREG-OVERREG-001'), []);
  // "sew" is deliberately omitted (sewed/sewn are both valid), so neither is
  // forced onto the other.
  assert.deepEqual(replacements('She has sewed it.', 'TNS-AUX-PARTICIPLE-001'), []);
});

test('irregular overregularized plurals are corrected and correct forms stay', () => {
  assert.deepEqual(replacements('The womans sat down.', 'NUM-OVERREG-PLURAL-001'), ['womans->women']);
  assert.deepEqual(replacements('The sheeps ate the grass.', 'NUM-OVERREG-PLURAL-001'), ['sheeps->sheep']);
  assert.deepEqual(replacements('Both wifes left early.', 'NUM-OVERREG-PLURAL-001'), ['wifes->wives']);
  assert.deepEqual(replacements('Their lifes were saved.', 'NUM-OVERREG-PLURAL-001'), ['lifes->lives']);
  assert.deepEqual(
    replacements('Three passer-bys watched.', 'NUM-OVERREG-PLURAL-001'),
    ['passer-bys->passers-by']
  );
  // Correct irregular plurals are never touched.
  assert.deepEqual(replacements('The women sat down.', 'NUM-OVERREG-PLURAL-001'), []);
  assert.deepEqual(replacements('The sheep were eating.', 'NUM-OVERREG-PLURAL-001'), []);
  assert.deepEqual(replacements('His wives left early.', 'NUM-OVERREG-PLURAL-001'), []);
});

test('double-possessive, reciprocal and let-object pronouns are corrected with restraint', () => {
  // PRON-DOUBLE-POSS-001: double possessives take a possessive pronoun.
  assert.deepEqual(replacements('A friend of me called.', 'PRON-DOUBLE-POSS-001'), [
    'A friend of me->A friend of mine',
  ]);
  assert.deepEqual(replacements('A colleague of her sent it.', 'PRON-DOUBLE-POSS-001'), [
    'A colleague of her->A colleague of hers',
  ]);
  // An ordinary "of" phrase is not a double possessive: "a photo of me".
  assert.deepEqual(replacements('A photo of me is on the wall.', 'PRON-DOUBLE-POSS-001'), []);
  assert.deepEqual(replacements('A friend of mine called.', 'PRON-DOUBLE-POSS-001'), []);

  // PRON-RECIPROCAL-001: uninflected as an object, possessive with -'s.
  assert.deepEqual(replacements('They respect each others.', 'PRON-RECIPROCAL-001'), [
    'each others->each other',
  ]);
  assert.deepEqual(replacements("They read each others' books.", 'PRON-RECIPROCAL-001'), [
    "each others'->each other's",
  ]);
  assert.deepEqual(replacements('They read each others books.', 'PRON-RECIPROCAL-001'), [
    "each others->each other's",
  ]);
  assert.deepEqual(replacements('They helped each others often.', 'PRON-RECIPROCAL-001'), [
    'each others->each other',
  ]);
  assert.deepEqual(replacements("They borrowed each other's books.", 'PRON-RECIPROCAL-001'), []);

  // PRON-CASE-LET-002: "let" takes an objective pronoun.
  assert.deepEqual(replacements('Let she decide.', 'PRON-CASE-LET-002'), ['Let she->Let her']);
  assert.deepEqual(replacements('Let they decide.', 'PRON-CASE-LET-002'), ['Let they->Let them']);
  assert.deepEqual(replacements('Let her decide.', 'PRON-CASE-LET-002'), []);
});

test('causative and perception objects are not agreement subjects or possessives', () => {
  // The bare infinitive stays uninflected and "her" stays an object pronoun.
  for (const sentence of [
    'Let her decide.',
    'Let the student decide.',
    'I saw her decide.',
    'I helped her choose.',
    'She helped the student write.',
    'They made the child clean the room.',
  ]) {
    const conflicting = analyzeBroadCoverage(sentence, [])
      .map((candidate) => candidate.ruleId)
      .filter((ruleId) =>
        ['BC-SVA-SINGULAR-001', 'BC-SVA-PLURAL-001', 'WORD-NOUN-FORM-001'].includes(ruleId)
      );
    assert.deepEqual(conflicting, [], `causative/perception complement was edited: ${sentence}`);
  }
  // A genuine noun-form error after "made a ..." is still fixed.
  assert.deepEqual(replacements('The committee made a unanimous decide.', 'WORD-NOUN-FORM-001'), [
    'decide->decision',
  ]);
});

test('wave-1 guards, myself coordination, let us and homework mass noun behave', () => {
  // "like" after "the same/such + noun" is a preposition, not a finite verb.
  assert.deepEqual(replacements('This is the same book like you described.', 'BC-SVA-SINGULAR-001'), []);
  assert.deepEqual(replacements('He has the same car like me.', 'BC-SVA-SINGULAR-001'), []);
  // "myself" in subject coordination is corrected by the coordination rules.
  assert.deepEqual(replacements('Myself and John finished the report.', 'AGR-PRON-SUBJECT-COORD-002'), [
    'Myself and John->John and I',
  ]);
  assert.deepEqual(
    replacements('Myself and my colleague completed the report.', 'AGR-PRON-SUBJECT-COORD-001'),
    ['Myself and my colleague->My colleague and I']
  );
  assert.deepEqual(replacements('Between myself and my colleague, it works.', 'AGR-PRON-SUBJECT-COORD-001'), []);
  // "let's to + verb" takes the bare infinitive.
  assert.deepEqual(replacements("Let's to go home.", 'VAL-CAUSATIVE-BARE-001'), ["Let's to go->Let's go"]);
  // "homework" is a mass noun.
  assert.deepEqual(replacements('The teacher gave us many homeworks.', 'NOUN-MASS-HOMEWORK-001'), [
    'many homeworks->a lot of homework',
  ]);
});

# Passage Hardening Plan

Status: proposed (not yet implemented)
Baseline: `main` at `3fc2d3c` (synced with `origin/main`)
Target: the ten-paragraph university passage supplied on 2026-12-21

## 1. Baseline

- Rule inventory: 469 rules (160 stable, 47 experimental, 262 candidate), bundle checksum `8e154889`.
- Existing tests: 204/204 passing, including 11 father-of-all-tests stress checks.
- Passage processing today: 36 applied edits, 1 suggestion, 12 guarded.

The pasted "output" is a partial repair, not a reference. Of its 36 applied edits:

- 33 are correct.
- 3 are overcorrections introduced by current rules:
  - `several language courses` -> `several languages courses` (`BC-DET-COUNT-001`)
  - `the research findings were better` -> `the research findings was better` (`BC-SVA-SINGULAR-001`)
  - `that it was important` -> `that was important` (`SYN-RESUMP-001`)
- 3 repairs are only partial because tense is still wrong:
  - `changes that has been made` -> `have been made` (needs `had been made`)
  - `the meeting have been postponed` -> `has been postponed` (needs `had been postponed`)
  - `he don't understand` -> `he doesn't understand` (needs `didn't understand`)

## 2. Residual inventory

Against the fully corrected target, 17 error types are still missed and 3 new overcorrections are present.

### 2.1 Overcorrections (must be fixed first)

| ID | Current output | Required output | Rule / cause |
| --- | --- | --- | --- |
| P0-1 | `several languages courses` | `several language courses` | `BC-DET-COUNT-001` pluralizes a noun adjunct before another noun |
| P0-2 | `the research findings was better` | `the research findings were better` | `BC-SVA-SINGULAR-001` crosses complementizer `that` and selects the wrong head |
| P0-3 | `He also reminded us that was important` | `He also reminded us that it was important` | `SYN-RESUMP-001` deletes `it` after complementizer `that` |
| P0-4 (probe) | `His earnings were high.` -> `His earnings was high.` | unchanged | `earnings` is not treated as plural-only |

### 2.2 Missed valency and structural repairs

| ID | Current output | Required output | Proposed family |
| --- | --- | --- | --- |
| P1-1 | `decided changing` | `decided to change` | `VAL-TO-INF-GERUND-001` |
| P1-2 | `managed completing` | `managed to complete` | `VAL-TO-INF-GERUND-001` |
| P1-3 | `refused answering` | `refused to answer` | `VAL-TO-INF-GERUND-001` |
| P1-4 | `too busy to attending` | `too busy to attend` | `VAL-TOO-TO-INF-001` |
| P1-5 | `insisted to collaborate` | `insisted on collaborating` | `VAL-INSIST-ON-GERUND-001` (existing rule; add `collaborate`) |
| P1-6 | `encouraged them not giving up` | `encouraged them not to give up` | `VAL-OBJ-TO-INF-001` |
| P1-7 | `an institution that its main objective is` | `an institution whose main objective is` | extend `PRON-WHOSE-REL-001` |
| P1-8 | `without informing nobody` | `without informing anybody` | `DET-DOUBLE-NEG-WITHOUT-001` |

### 2.3 Missed agreement and question repairs

| ID | Current output | Required output | Proposed family |
| --- | --- | --- | --- |
| P1-9 | `a professor who teach` | `a professor who teaches` | fix `findSubject` relative-clause subject selection; existing `BC-SVA-SINGULAR-001` owns the edit |
| P1-10 | `asked me where was I working` | `asked me where I was working` | extend `EMBED-QUESTION-INVERSION-002` to allow an indirect object after the reporting verb |

### 2.4 Missed tense and backshift repairs

| ID | Current output | Required output | Proposed family |
| --- | --- | --- | --- |
| P2-1 | `because I have an important meeting` | `because I had an important meeting` | `TNS-PAST-FRAME-HAVE-001` |
| P2-2 | `the changes that have been made` | `the changes that had been made` | `TNS-RELATIVE-PAST-PERFECT-001` |
| P2-3 | `the meeting has been postponed` | `the meeting had been postponed` | extend `TNS-REPORTED-PERFECT-001` |
| P2-4 | `he doesn't understand` | `he didn't understand` | `TNS-REPORTED-DONT-001` (or extend `AGR-PRON-DONT-001` for past reporting frames) |
| P2-5 | `I have learned many useful things` | `I had learned many useful things` | `TNS-PAST-FRAME-PERFECT-001` |
| P2-6 | `he will send us the documents` | `he would send us the documents` | `TNS-REPORTED-FUTURE-001` |
| P2-7 | `as soon as he would return` | `as soon as he returned` | `TNS-TEMPORAL-WOULD-PAST-001` |

## 3. Corrected target

The acceptance fixture should use the corrected target below, not the partial output pasted in the request:

- `because I had an important meeting`
- `a professor who teaches several language courses`
- `changes that had been made`
- `the meeting had been postponed`
- `he didn't understand`
- `decided to change ... without informing anybody`
- `refused to answer`
- `too busy to attend`
- `an institution whose main objective is`
- `the research findings were better`
- `where I was working`
- `managed to complete`
- `insisted on collaborating`
- `encouraged them not to give up`
- `he would send ... as soon as he returned`
- `it was important that every participant submits their report` (backshifted indicative; present-tense `It is essential that every applicant submits a sample.` still becomes `submit`)
- `I had learned many useful things`

Everything else in the corrected output is already expressed by the 33 correct applied edits.

## 4. Workstream P0: precision repairs (blocking)

### P0-1 `BC-DET-COUNT-001` compound-noun guard

- File: `src/engine/broadCoverage.ts` (quantifier/plural detector).
- Change: after selecting the candidate noun, skip pluralization when the next term is another noun (a noun adjunct/compound), including `language courses`, `research findings`, `student books`.
- Keep: `several courses`, `many students`, `few opportunities`.
- Add negative metadata and regression cases for `several language courses` and `several research findings`.

### P0-2 complementizer `that` is not a relative pronoun

- Files: `src/engine/broadCoverage.ts` (`findSubject` relative-clause crossing), `src/rules.ts` / `SYN-RESUMP-001` detector.
- Root cause: both defects come from treating every `that` as a relative pronoun.
- Change:
  - In `findSubject`, only treat `that` as a relative pronoun when it is immediately preceded by a noun-like antecedent. Do not cross a finite verb that follows complementizer `that`.
  - In `SYN-RESUMP-001`, restrict `that it ...` to genuine relative clauses, or remove `that` from the auto-applied pattern and leave only `which it ...`. `that it is/was` after a reporting verb is a complement clause and must survive.
- Regressions:
  - `He said that the research findings were better.` -> unchanged
  - `The professor explained that the results were significant.` -> unchanged
  - `He reminded us that it was important that every participant submit their report.` -> unchanged
  - `She said that it was important.` -> unchanged
  - `The report says that the data are reliable.` -> unchanged
  - Existing true positives still work: `The book which it was on the table.` -> `The book which was on the table.` and `He is the man who he called me.` -> `He is the man who called me.`

### P0-3 plural-only nouns

- File: `src/engine/lexicon.ts`.
- Add a `PLURAL_ONLY_NOUNS` set (or extend `IRREGULAR_PLURALS`) for `earnings`, `savings`, `goods`, `clothes`, `customs`, `arms`, `surroundings`, `premises`, `belongings`, `congratulations`, `thanks`, `sales`, `odds`, `whereabouts`, `outskirts`, `riches`, `wages`.
- Use it in agreement and apostrophe guards instead of ad hoc lists.
- Regression: `His earnings were high.` -> unchanged.

## 5. Workstream P1: new high-confidence families

Each new auto-applied rule needs:

1. Metadata positive/negative examples in `src/engine/broadCoverageRules.ts`.
2. Regression promotion in `src/engine/ruleLifecycle.ts`.
3. Held-out cases in `wave2Coverage.test.ts`.
4. Passage attribution in `passageHardening.test.ts`.
5. Canonical/bundle/ledger/evidence regeneration.

### P1-1 `VAL-TO-INF-GERUND-001`

- Category: `SYN`; auto-apply.
- Pattern: conservative to-infinitive verb list + gerund -> same verb + `to` + base.
- Verb list: `manage`, `refuse`, `decide`, `promise`, `offer`, `hope`, `plan`, `want`, `need`, `expect`, `intend`, `fail`, `pretend`, `claim`, `tend`, `hesitate`, `struggle`, `learn`, `agree`, `ask`, `prepare`, `arrange`, `afford`, `deserve`.
- Guards:
  - Skip gerund-noun readings (`accounting`, `marketing`, `engineering`, `teaching`, `writing`, `swimming`, etc.) when no object follows.
  - Require a known verb after `toGerund`.
- Positive examples:
  - `They managed completing the task.` -> `They managed to complete the task.`
  - `He refused answering the question.` -> `He refused to answer the question.`
  - `She decided changing the dates.` -> `She decided to change the dates.`
- Negative examples:
  - `They managed to complete the task.`
  - `She manages accounting.` (leave unchanged)
  - `He enjoys swimming.` (leave unchanged)

### P1-2 `VAL-OBJ-TO-INF-001`

- Category: `SYN`; auto-apply.
- Pattern: object-taking to-infinitive verb + object + optional `not` + gerund -> verb + object + `not` + `to` + base.
- Verb list: `encourage`, `urge`, `persuade`, `advise`, `remind`, `tell`, `ask`, `want`, `expect`, `allow`, `permit`, `force`, `invite`, `convince`, `instruct`, `order`, `warn`, `teach`.
- Guards: exclude perception/causative verbs (`see`, `hear`, `watch`, `feel`, `notice`, `make`, `let`, `have`, `help`) that take bare or gerund complements.
- Positive: `The professor encouraged them not giving up.` -> `The professor encouraged them not to give up.`
- Negative: `The professor encouraged them not to give up.` / `I saw him running.` (unchanged)

### P1-3 `VAL-TOO-TO-INF-001`

- Category: `SYN`; auto-apply.
- Pattern: `too` + adjective + `to` + gerund -> `too` + adjective + `to` + base.
- Guard: adjective must be a known adjective; gerund must be a verb.
- Positive: `I was too busy to attending the meeting.` -> `I was too busy to attend the meeting.`
- Negative: `I was too busy to attend the meeting.` / `He is too old enough.` stays owned by `DET-ENOUGH` rules.

### P1-4 `VAL-INSIST-ON-GERUND-001` completion

- File: `src/engine/coverageGaps.ts`.
- The rule exists but rejects `collaborate` because it is missing from `BASE_VERBS`.
- Add `collaborate`, `cooperate`, `negotiate`, `participate`, `specialize`, `concentrate`, `focus`, `rely`, `depend` as needed; prefer a morphology check over a narrow hand list.
- Positive: `They insisted to collaborate.` -> `They insisted on collaborating.`
- Negative: `They insisted on collaborating.`

### P1-5 `PRON-WHOSE-REL-001` extension

- File: `src/engine/broadCoverage.ts`.
- Add `that`/`which` + possessive (`its`/`their`/`his`/`her`) + noun + finite verb -> `whose` + noun + finite verb.
- Require the relative word to follow a noun antecedent, so complementizer `that its ...` after a reporting verb is not touched.
- Positive: `an institution that its main objective is to promote cooperation` -> `an institution whose main objective is to promote cooperation`.
- Negative: `He said that its main objective is to promote cooperation.` -> unchanged.

### P1-6 `DET-DOUBLE-NEG-WITHOUT-001`

- Category: `DET` or `SYN`; auto-apply.
- Pattern: `without` + gerund + `nobody`/`nothing`/`nowhere` -> `anybody`/`anything`/`anywhere`.
- Positive: `He left without informing nobody.` -> `He left without informing anybody.`
- Negative: `He left without informing anybody.`

### P1-7 `EMBED-QUESTION-INVERSION-002` indirect object

- File: `src/rules.ts`.
- Allow optional `me|us|him|her|them|you` between the reporting verb and the wh-phrase.
- Positive: `He asked me where was I working.` -> `He asked me where I was working.`
- Negative: `He asked me where I was working.` / direct question `Where was I working?` unchanged.

### P1-8 long-sentence relative agreement

- File: `src/engine/broadCoverage.ts` (`findSubject`).
- Standalone `A professor who teach several language courses.` already corrects `teach` -> `teaches`; in the full sentence it does not. Fix the subject detector so the relative clause subject is found when the reporting `because` clause precedes it.
- Add the full sentence and a shorter variant to the regression suite.
- No new rule id is needed if `BC-SVA-SINGULAR-001` owns the edit.

## 6. Workstream P2: tense and backshift families

These are the highest-risk rules. Keep each one narrow, and fall back to suggestion-only if a guard cannot make it safe.

### P2-1 `TNS-PAST-FRAME-HAVE-001`

- Pattern: past-time anchor in the sentence (`yesterday`, `last night/week/month/year`, `ago`, `when + past clause`) + `because` + subject + `have/has` + noun phrase -> `had`.
- Guard: `have/has` must be possessive, not `have to` obligation, and not part of a perfect (`have + participle` is handled separately).
- Positive: `Yesterday, I went to the university because I have an important meeting.` -> `... because I had an important meeting.`
- Negative: `Yesterday, I went to the university because I had an important meeting.` / `I have to study.` unchanged.

### P2-2 `TNS-RELATIVE-PAST-PERFECT-001`

- Pattern: past matrix clause + noun + `that/which` + `have/has` + participle -> `had` + participle.
- Guard: matrix clause must contain a past-tense finite verb or past-time anchor; skip direct quotes.
- Positive: `When I arrived, the changes that have been made were obvious.` -> `... that had been made ...`
- Negative: `The changes that have been made are significant.` (present relevance; leave unchanged unless a past anchor is present).

### P2-3 `TNS-REPORTED-PERFECT-001` extension

- File: `src/engine/broadCoverage.ts`.
- Current regex only accepts a one-word subject after `that`; extend to a noun phrase and add `aware`, `knew`, `realized`, `learned`, `remembered`, `noticed`, `discovered`, `announced`, `confirmed` frames.
- Positive: `Neither the professor nor his assistants were aware that the meeting has been postponed.` -> `... had been postponed.`
- Positive: `He said that the research findings have been published.` -> `... had been published.`
- Negative: `He is aware that the meeting has been postponed.` (present frame; leave unchanged).

### P2-4 `TNS-REPORTED-DONT-001`

- Pattern: past reporting verb (`told`, `said`, `asked`, `explained`, `thought`, `knew`, `realized`) + `that` + subject + `don't/doesn't` + base -> `didn't` + base.
- Keep the existing `AGR-PRON-DONT-001` for present frames.
- Positive: `He told me that he don't understand.` -> `He told me that he didn't understand.`
- Positive: `He told me that he doesn't understand.` -> `He told me that he didn't understand.` (past reporting frame)
- Negative: `He says that he doesn't understand.` (present frame; leave unchanged).

### P2-5 `TNS-PAST-FRAME-PERFECT-001`

- Pattern: past main verb + subordinate perception/reporting frame (`feeling that`, `knowing that`, `thinking that`, `realizing that`) + subject + `have/has` + participle -> `had` + participle.
- Start narrower than a document-wide past-tense heuristic.
- Positive: `I left the university feeling that I have learned many useful things.` -> `... that I had learned ...`
- Negative: `I feel that I have learned many useful things.` unchanged.

### P2-6 `TNS-REPORTED-FUTURE-001`

- Pattern: past reporting verb (`promised`, `said`, `told`, `explained`, `announced`, `confirmed`, `thought`, `believed`, `knew`) + `that` + subject + `will` + base -> `would` + base.
- Positive: `The professor promised that he will send us the documents.` -> `... he would send ...`
- Negative: `The professor promises that he will send us the documents.` unchanged.

### P2-7 `TNS-TEMPORAL-WOULD-PAST-001`

- Pattern: past/future-in-past matrix clause + temporal connector (`as soon as`, `when`, `after`, `before`, `until`, `once`) + subject + `would` + base -> subject + simple past.
- Guard: only when the matrix clause is past or contains a future-in-past `would`.
- Positive: `He promised that he would send the documents as soon as he would return.` -> `... as soon as he returned.`
- Negative: `He will send the documents as soon as he returns.` unchanged.

## 7. Fixtures and tests

### 7.1 New passage fixture

Create `src/engine/__tests__/fixtures/passageHardening.ts`:

- `PASSAGE_INPUT`: the original ten-paragraph passage.
- `PASSAGE_EXPECTED`: the fully corrected passage from section 3.
- `PASSAGE_EDITS`: sentence or phrase-level source -> target rows for attribution.
- `PASSAGE_CONTROLS`: the corrected sentences plus the P0 lookalikes.

### 7.2 New passage test

Create `src/engine/__tests__/passageHardening.test.ts`:

1. `PASSAGE_INPUT` -> `PASSAGE_EXPECTED` exactly.
2. `PASSAGE_EXPECTED` -> unchanged with zero applied edits (fixed point).
3. Every `PASSAGE_EXPECTED` sentence in isolation -> unchanged.
4. Every expected edit is attributed to the intended rule id.
5. Re-running `PASSAGE_INPUT` gives identical output and rule sequence.
6. P0 controls receive zero applied edits:
   - `several language courses`
   - `the research findings were better`
   - `He said that it was important`
   - `His earnings were high.`
   - `The professor explained that the results were significant.`
   - `He asked me where I was working.`
7. Protected spans: quotes, URLs, code, footnotes, Unicode remain byte-identical.

### 7.3 Family and precision tests

- Add `src/engine/__tests__/wave2Coverage.test.ts` with held-out positive and negative cases for every new family.
- Extend `src/engine/__tests__/precisionRegressions.test.ts` with the P0 overcorrection cases.
- Extend `src/engine/__tests__/fixtures/fatherOfAllTests.ts` with new rows and controls, then run `npm run test:father`.
- Keep the 50-sentence `adversarialPassage.test.ts` as a mandatory fixed-point regression.

### 7.4 Rule lifecycle and generated artifacts

For every new auto-applied rule:

- Add `positive` and `negative` metadata to `src/engine/broadCoverageRules.ts`.
- Add a promotion entry in `src/engine/ruleLifecycle.ts` pointing to `wave2Coverage.test.ts` or `passageHardening.test.ts`.
- If a rule starts suggestion-only, do not promote it until evidence is certified.

After rule/metadata changes run:

```bash
npm run rules:export
npm run rules:validate
npm run rules:check
npm run rules:ledger
npm run rules:evidence
npm run rules:ledger:check
npm run rules:evidence:gate
npm run eval:grammar:gate
npm test
npm run lint
```

Regenerate only through the scripts; do not hand-edit `grammar_rules.canonical.json`, the bundle, or generated docs.

## 8. Execution order and commits

1. **Commit A - P0 precision repairs**
   - `BC-DET-COUNT-001` compound-noun guard.
   - Complementizer `that` guard in `findSubject` and `SYN-RESUMP-001`.
   - `earnings` plural-only handling.
   - Precision regressions.
   - Run full suite. Commit.

2. **Commit B - P1 valency and structural families**
   - `VAL-TO-INF-GERUND-001`, `VAL-OBJ-TO-INF-001`, `VAL-TOO-TO-INF-001`, `DET-DOUBLE-NEG-WITHOUT-001`.
   - `PRON-WHOSE-REL-001` extension, `VAL-INSIST-ON-GERUND-001` verb coverage, `EMBED-QUESTION-INVERSION-002` indirect object.
   - Long-sentence relative agreement fix.
   - Metadata, lifecycle promotions, `wave2Coverage.test.ts`.
   - Run full suite. Commit.

3. **Commit C - P2 tense and backshift families**
   - `TNS-PAST-FRAME-HAVE-001`, `TNS-RELATIVE-PAST-PERFECT-001`, `TNS-REPORTED-PERFECT-001` extension, `TNS-REPORTED-DONT-001`, `TNS-PAST-FRAME-PERFECT-001`, `TNS-REPORTED-FUTURE-001`, `TNS-TEMPORAL-WOULD-PAST-001`.
   - Metadata, lifecycle promotions, positive/negative controls.
   - Run full suite. Commit.

4. **Commit D - passage integration and generated artifacts**
   - Add `passageHardening` fixture/test and extend father corpus.
   - Regenerate canonical pack, bundle, ledger, evidence.
   - Run all gates. Commit.
   - Push to GitHub only if requested.
   - Redeploy to Vercel only if requested.

## 9. Acceptance criteria

- `PASSAGE_INPUT` produces `PASSAGE_EXPECTED` exactly.
- `PASSAGE_EXPECTED` receives zero applied edits and is a fixed point.
- All P0 controls receive zero applied edits.
- `npm test` green, including `test:father`.
- `npm run lint` clean.
- `rules:export` reports 0 warnings.
- `rules:check` reports no drift.
- `rules:ledger:check` is up to date.
- `rules:evidence:gate` has 0 certified gaps (the existing 1 experimental gap is unchanged).
- `eval:grammar:gate` remains 0/74 residual.
- Every new auto-applied rule has metadata examples and a lifecycle promotion.

## 10. Risks and mitigations

- **Tense rules overcorrecting valid present tense**: keep P2 guards narrow and prefer suggestion-only when context is ambiguous; start with the explicit reporting and temporal frames in this passage.
- **Plural-only and compound nouns**: use explicit sets, never generic `-s` stripping; keep `goes` -> `go` mapping untouched.
- **Complementizer `that`**: fix centrally in `findSubject` and `SYN-RESUMP-001`; add lookalike controls before adding new `that`-based rules.
- **Generated artifact drift**: only regenerate through scripts and run all gates before commit.
- **Do not use the pasted partial output as golden**: it contains the three P0 overcorrections and the unresolved P1/P2 errors.

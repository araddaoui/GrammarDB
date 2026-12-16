# Grammar-only evaluation contract

Status: active  
Contract version: 1.0.0  
Engine under test: IdiomOptima deterministic grammar engine (`IdiomOptimaEngine.process`)  
Scope owner: GrammarDB

## 1. Purpose

This contract defines how GrammarDB measures deterministic grammar correction on its own.

The other two correction layers are explicitly out of scope:

- nonnative clunky-expression -> native-expression corrections;
- AI-style-expression -> native-expression corrections.

Those layers are evaluated separately. A change to a grammar rule must be judged by whether it improves grammar correction without damaging valid text, not by whether it makes prose more stylish or more natural.

The purpose of this contract is to answer one question honestly:

> Of the grammar errors in a held-out gold corpus, what share does the deterministic GrammarDB correct by itself, and what share remains for a later LLM or human review step?

## 2. What is in scope

A gold issue is in scope only when it is a genuine grammar, usage, or mechanics error that has at least one clear, meaning-preserving correction.

In-scope categories use the engine's existing labels:

- `AGR` — subject-verb and related agreement
- `TNS` — tense and aspect
- `MODAL` — modal verb complementation
- `COND` — conditional constructions
- `SYN` — clause structure, word order, subordination, passive form
- `ART` — articles and determiners
- `NUM` — countability and number
- `PREP` — prepositions and complementation
- `PRON` — pronoun case, reference, and form
- `WORD` — word form and derivation
- `ADV` — adverb form and placement
- `SPELL` — spelling and typographical errors in words
- `PUN` — punctuation and spacing
- `USAGE` — settled usage errors such as confusable forms

## 3. What is out of scope

The following must not be recorded as grammar targets:

- `STYLE`, `CONCISE`, and `COLLOC` preferences such as concision, register, voice, idiom, or collocation;
- expression naturalness handled by the other two correction layers;
- dialect variation (for example US/UK spelling or accepted preposition variants);
- optional stylistic rewrites where the original is already grammatical;
- meaning-changing rewrites, including changes to negation, modality, agency, quantifier scope, or tense where more than one reading is plausible;
- errors inside protected spans when quote protection is active: code, URLs, emails, citations, equations, or quoted material protected by the evaluation configuration;
- deliberate fragments, headings, poetry, or dialogue where a sentence-level rule cannot be applied safely.

If the engine changes out-of-scope text during evaluation, that change is **not** a grammar success. It is counted as an introduced or non-target edit.

## 4. Object under test and configuration

The harness runs the real `IdiomOptimaEngine` on each corpus input and scores the **final output text**. It does not score rule metadata, proposed-only suggestions, or internal unit tests.

Baseline configuration:

- `mode`: `autoApply`
- `protectQuotes`: `true`
- `enableL1Support`: `false`
- `maxPasses`: `3`
- `minAutoApplyConfidence`: reported with every result. The current workbench default is `0.95`; the specification target is `0.98`. Baseline reports may show both so the policy gap is visible.

Only deterministic edits are allowed in the primary measurement. No LLM calls are made.

## 5. Gold corpus rules

A corpus file follows the schema in `src/evaluation/types.ts` and is validated by `src/evaluation/corpus.ts`.

### 5.1 Case fields

- `id`: stable unique case identifier.
- `split`: `dev` for rule development, `holdout` for final measurement.
- `stratum`: `clean`, `protected`, `mechanical`, `grammar`, or `mixed`.
- `input`: original text.
- `goldIssues`: target grammar issues in `input`.
- `mustNotChange`: optional spans that must survive untouched (protected material, fixed quotations, etc.).
- `expectedOutput`: canonical output created by replacing each issue with its first accepted correction. Validation checks that it agrees with the issues.
- `source`: provenance such as `migrated:src/benchmark/corpus.json#mech-001` or `seed-authored`.
- `tags` / `notes`: optional diagnosis metadata.

### 5.2 Issue fields

- `start`, `end`: UTF-16 code-unit offsets into `input`, with `start < end`, using the same indexing as JavaScript strings. `end` is exclusive.
- `original`: must equal `input.slice(start, end)`.
- `accepted`: one or more complete replacement strings for the whole span. Deletion is represented by `""`. Every accepted value must differ from `original`; duplicate alternatives are rejected.
- `category`: one of the in-scope grammar categories.
- `severity`: `minor`, `major`, or `critical` (optional metadata; not used to weight the primary metrics).
- `note`: optional explanation.

Issue spans must be minimal contiguous windows that contain the correction. Issue spans may not overlap one another. `mustNotChange` spans may not overlap issue spans.

Gold reflects correct English, not what the current engine happens to output. An error the engine cannot yet fix is still a gold issue and therefore counts against coverage.

### 5.3 Splits and labels

- `dev` cases may be inspected while developing rules.
- `holdout` cases must not be used to author or tune individual rules. If the holdout is ever tuned on, it must be retired and replaced with fresh cases before making a performance claim.
- A corpus is `seed-provisional` until a human editor has reviewed and adjudicated its labels. Only a `human-adjudicated` corpus is suitable for external performance claims.

## 6. How the final output is scored

1. Run the engine on `input` and capture `actualOutput`.
2. Compute a minimal diff from `input` to `actualOutput`, grouped into `TextHunk` records `{ start, end, replacement }` in input coordinates. An insertion has `start === end`. Alignment is token based (words, whitespace runs, and single punctuation characters) with character-level refinement inside replaced tokens, so the diff does not match one letter inside a deleted phrase to a letter in the next word and keeps separate edits in adjacent words separate. Adjacent pure deletions merge into one deletion region; an insertion next to a deleted token merges into one replacement.
3. Assign each hunk to a gold issue when the hunk lies wholly inside that issue span. An insertion is allowed at either edge of a span. Because edits at a whitespace boundary are alignment-ambiguous, a plain deletion that extends beyond a span only over whitespace is clamped to the span, and a plain insertion separated from a span only by whitespace is shifted into the span when the transformation is exactly equivalent (for example inserting `" had"` before the space before `"already started"` is treated as inserting `"had "` at the start of the span). This adjusted hunk is attributed to that issue and is not an introduced edit.
4. Build the effective replacement for each issue by applying its assigned (possibly boundary-adjusted) hunks to the issue's slice of `input`.
5. Classify each gold issue:
   - `fixed`: at least one hunk was assigned and the effective replacement matches an accepted string; after a whitespace-boundary adjustment, boundary whitespace is ignored for this comparison (for example deleting `"him"` from a span `"him "` replaces it with a space, which is equivalent to the accepted deletion `""`);
   - `unfixed`: no hunk was assigned and no crossing hunk touched the span;
   - `incorrect`: hunks were assigned but the effective replacement is not accepted, or a crossing hunk modified the span.
6. Any hunk not assigned to a gold issue (directly or by boundary adjustment) is an `introduced` edit:
   - `outside-target-spans`: the change is outside all gold issues;
   - `crossed-target-span`: the change overlaps a gold issue but is not contained in it, so it is both an introduced edit and forces that issue to be `incorrect`.
7. A `mustNotChange` violation is any original diff hunk overlapping a must-not-change span (or inserting inside its inclusive boundaries).

## 7. Definitions and formulas

Let:

- `G` = total gold target issues;
- `F` = issues classified `fixed`;
- `U` = issues classified `unfixed`;
- `C` = issues classified `incorrect`;
- `I` = introduced edits (hunks not assigned to a gold issue).

By construction, `G = F + U + C`.

Define residual errors after the deterministic layer:

```text
R = U + C + I
```

A correct target issue remains one correct correction even if the diff needed more than one hunk to express it. An incorrectly changed target issue counts as one incorrect correction. Each introduced hunk counts as one non-target correction.

Primary metrics:

```text
Gross deterministic resolution = F / G
Residual error burden           = (U + C + I) / G
Net error reduction             = (G - R) / G = (F - I) / G
Auto-apply precision            = F / (F + C + I)      [1 when there are no edits]
Introduced edit rate            = I / (F + C + I)      [0 when there are no edits]
Clean-control change rate       = changed control docs / control docs
Clean-control stability         = 1 - clean-control change rate
Document no-residual rate       = docs with zero residual errors / all docs
Documents needing review rate   = 1 - document no-residual rate
```

`control docs` are cases with zero gold issues (`clean` and `protected` strata). A control doc is "changed" when the final diff contains at least one hunk.

The gross resolution is the simplest answer to "what percentage does GrammarDB fix by itself?" The residual burden is the number that matters for LLM cost: it counts target errors that remain and errors the deterministic layer introduced. Net error reduction can be lower than gross resolution and shows the cost of over-correction.

`document no-residual rate` is an annotated proxy for "documents that need no further correction"; on real texts it is only as good as the gold annotations.

## 8. Required reporting

Every evaluation report records:

- corpus id and version, engine version, timestamp, and resolved configuration;
- overall metrics and counts;
- metrics by split (`dev`, `holdout`, `all`);
- metrics by stratum;
- counts and resolution by grammar category;
- per-case outcomes with issue statuses, diff hunks, introduced edits, and violations;
- engine diagnostics: applied candidate count, suggested/suppressed counts, passes, and processing time.

## 9. Limitations of the seed pilot corpus

`evaluation/corpora/grammar-pilot.v1.json` is a **seed-provisional** pilot built from:

- the repository's existing 30-case benchmark corpus, adapted to this contract and placed in `dev` (it has already been seen by engine development); and
- newly authored holdout cases covering single-family grammar errors, mechanics, clean controls, protected controls, and short mixed paragraphs.

It validates the format, harness, and baseline plumbing. It is not a representative sample of real user writing and its labels have not been human-adjudicated. Real grammar-error texts from the target workflow should be added to a new corpus version before treating percentages as production evidence.

To add real cases:

1. Copy the corpus to a new versioned file.
2. Add cases with accurate spans and accepted corrections.
3. Mark each case with its provenance and split.
4. Validate by running the evaluator (it fails closed on schema errors).
5. Have a human adjudicate labels, then raise the corpus status to `human-adjudicated`.

## 10. Commands

```bash
npm run eval:grammar
npm run eval:grammar -- --split holdout --min-confidence 0.98
npm run eval:grammar -- --json reports/grammar-eval.json
```

Harness logic tests live in `src/evaluation/__tests__/` and run with the normal `npm test`.

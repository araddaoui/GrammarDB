# Grammar pilot baseline (grammar-only evaluation)

**Corpus:** `idiomoptima.grammar.pilot@1.0.0` (`seed-provisional`)  
**Engine under test:** IdiomOptima deterministic engine `0.2.0`  
**Evaluation contract:** `docs/GRAMMAR_EVALUATION_CONTRACT.md` (v1.0.0)  
**Generated:** 2026-12-15

> **Provisional result.** This corpus is a seed pilot: 30 dev cases are
> migrated from the legacy repository benchmark (already seen by engine
> development), and 41 holdout cases are seed-authored rather than sampled from
> real user texts. Labels have not been human-adjudicated. These percentages
> validate the harness and expose concrete gaps; they are **not** real-world
> grammar-correction rates. A fresh corpus built from real user texts and
> adjudicated by a human editor is required before making performance claims.

## Configuration

- `mode`: `autoApply`
- `enableL1Support`: `false` (nonnative layer out of scope)
- `protectQuotes`: `true`
- `maxPasses`: `3`
- `minAutoApplyConfidence`: `0.95` (workbench default) and `0.98` (spec target)

Both thresholds produced identical output/metrics on this corpus. The engine
applied candidates with confidence in the same set under both settings.

## Corpus composition

71 documents, 70 annotated gold grammar issues.

| Split | Docs | Target docs | Gold issues | Purpose |
|---|---:|---:|---:|---|
| `dev` | 30 | 14 | 27 | Migrated legacy benchmark (already exposed to rule development) |
| `holdout` | 41 | 29 | 43 | Fresh seed-authored cases: clean/protected controls, single-family errors, mixed paragraphs |

Strata: `clean` (14 docs), `protected` (14 docs), `mechanical` (12 docs, 13 issues), `grammar` (25 docs, 25 issues), `mixed` (6 docs, 32 issues).

## Headline metrics (threshold 0.95; same at 0.98)

| Metric | Value |
|---|---:|
| Gold issues (`G`) | 70 |
| Fixed (`F`) | 43 |
| Unfixed (`U`) | 26 |
| Incorrect (`C`) | 1 |
| Introduced edits (`I`) | 2 |
| Residual errors (`R = U + C + I`) | 29 |
| Gross deterministic resolution (`F / G`) | **61.4%** |
| Residual error burden (`R / G`) | **41.4%** |
| Net error reduction (`(G - R) / G`) | **58.6%** |
| Auto-apply precision (`F / (F + C + I)`) | **93.5%** |
| Introduced edit rate (`I / (F + C + I)`) | **4.3%** |
| Clean/protected control change rate | **0.0%** (0 of 28 controls changed; stability 100.0%) |
| Must-not-change violations | **0** |
| Document no-residual rate | **67.6%** (review-needed 32.4%; target-only 46.5%) |
| Exact canonical output rate | 67.6% |
| Engine diagnostics | avg applied candidates 0.65; avg processing ~6–7 ms/doc |

## By split

| Split | Docs | Target docs | Issues | Fixed | Unfixed | Incorrect | Introduced | Residual | Gross | Burden | Precision | Clean chg | No residual |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `all` | 71 | 43 | 70 | 43 | 26 | 1 | 2 | 29 | 61.4% | 41.4% | 93.5% | 0.0% | 67.6% |
| `dev` | 30 | 14 | 27 | 24 | 3 | 0 | 0 | 3 | 88.9% | 11.1% | 100.0% | 0.0% | 90.0% |
| `holdout` | 41 | 29 | 43 | 19 | 23 | 1 | 2 | 26 | 44.2% | 60.5% | 86.4% | 0.0% | 51.2% |

The dev/holdout gap (88.9% vs 44.2% gross resolution) is expected given that
the dev seed came from the legacy benchmark used during engine development and
the holdout contains unseen error families. It should not be read as a
generalization estimate until the corpus is rebuilt from real user texts.

## By stratum

| Stratum | Docs | Target docs | Issues | Fixed | Unfixed | Incorrect | Introduced | Residual | Gross | Burden | Precision | Clean chg | No residual |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `clean` | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 100.0% | 0.0% | 100.0% |
| `protected` | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 100.0% | 0.0% | 100.0% |
| `mechanical` | 12 | 12 | 13 | 10 | 3 | 0 | 0 | 3 | 76.9% | 23.1% | 100.0% | n/a | 75.0% |
| `grammar` | 25 | 25 | 25 | 12 | 13 | 0 | 2 | 15 | 48.0% | 60.0% | 85.7% | n/a | 44.0% |
| `mixed` | 6 | 6 | 32 | 21 | 10 | 1 | 0 | 11 | 65.6% | 34.4% | 95.5% | n/a | 0.0% |

All clean and protected controls were left untouched, and no protected span
(email, inline code, citation, quote, URL, equation, shortcut, or fixed
`mustNotChange` span) was modified.

## By grammar category

| Category | Total | Fixed | Unfixed | Incorrect | Gross resolution |
|---|---:|---:|---:|---:|---:|
| `AGR` | 16 | 14 | 2 | 0 | 87.5% |
| `TNS` | 5 | 0 | 4 | 1 | 0.0% |
| `MODAL` | 4 | 2 | 2 | 0 | 50.0% |
| `COND` | 1 | 1 | 0 | 0 | 100.0% |
| `SYN` | 6 | 1 | 5 | 0 | 16.7% |
| `ART` | 3 | 1 | 2 | 0 | 33.3% |
| `NUM` | 4 | 4 | 0 | 0 | 100.0% |
| `PREP` | 2 | 2 | 0 | 0 | 100.0% |
| `PRON` | 5 | 1 | 4 | 0 | 20.0% |
| `WORD` | 6 | 2 | 4 | 0 | 33.3% |
| `ADV` | 1 | 1 | 0 | 0 | 100.0% |
| `SPELL` | 9 | 8 | 1 | 0 | 88.9% |
| `PUN` | 8 | 6 | 2 | 0 | 75.0% |

(No `USAGE` issues are present in the pilot corpus. Denominator is 70 issues.)

## Concrete findings

### Deterministic coverage gaps (unfixed targets, 26 issues)

- **Tense/aspect (`TNS` 0/5, four unfixed):** does not yet fix past-perfect
  after past-time frames (`already started` after `By the time we arrived`),
  present perfect with definite past time (`has finished ... yesterday`),
  narrative past (`results become`), or backshift (`has forgotten` in reported
  speech). The fifth TNS issue was changed incorrectly (below).
- **Syntax and pronouns (5 `SYN` + 4 `PRON` unfixed):** comparative doubling
  (`more taller`), redundant relative pronoun (`who I met him`), bare-infinitive
  modal (`must to finish`, `can sings`), possessive relative (`which cover`),
  reflexive agreement (`employees ... himself`), pronoun case after a
  preposition (`between you and I`), and `whom` as subject (`students whom want`).
- **Word form / confusables (4 `WORD` unfixed):** `decide` vs `decision`,
  `logic` vs `logical`, `there` vs `their` (two occurrences).
- **Articles (2 `ART` unfixed):** missing article before vowel-sound noun
  (`is honest man`), missing definite article (`in east`).
- **Agreement (2 `AGR` unfixed):** long-distance agreement across a relative
  clause (`reports that the auditor submitted was`), and an existential
  `There is many reasons`.
- **Mechanics (3 unfixed):** `walk` missing terminal period, missing comma in a
  list item (`a designer a developer`), and `achived` misspelling.
- **Migrants retained for honesty:** the two legacy `parser` cases
  (`more taller`, `am agree`) are now real gold targets and both remain unfixed;
  `his doctor` → `their doctor` in the broad sample remains unfixed.

### Incorrect target edit (1 issue)

- `holdout-mixed-001` (`TNS`): `the team conduct a survey` → engine outputs
  `the team conducts a survey` (3rd-person singular present) instead of the
  contextually required past `conducted`. The change lands inside the gold span
  but is not an accepted correction, so it is counted `incorrect`.

### Introduced / non-target edits (2 hunks)

- `holdout-prep-001` (`She is married with a software engineer.`): engine fixes
  `married with` → `married to` (gold fixed), but `ART-MASS-001` also deletes
  the article `a` before `software engineer`, producing `She is married to
  software engineer.` This is one introduced edit outside target spans.
- `holdout-syn-002` (`The man who I met him yesterday is my uncle.`): the target
  `him` deletion is unfixed, and `BC-SVA-PLURAL-001` additionally rewrites
  `is` → `am` (triggered by the nearby `I`), yielding `... my uncle` as `... am
  my uncle.` This is one introduced edit and an overcorrection.

### Clean and protected controls

28 control documents (14 clean, 14 protected) with zero gold issues; all 28
produced zero diff hunks and zero `mustNotChange` violations at both 0.95 and
0.98. This shows restraint on the seed controls only; real-text control
coverage still needs expansion.

## Reproduce

```bash
npm run eval:grammar -- --min-confidence 0.95 --json reports/grammar-pilot-v1-baseline-095.json
npm run eval:grammar -- --min-confidence 0.98 --json reports/grammar-pilot-v1-baseline-098.json
```

Full per-case JSON reports are written under `reports/` (ignored by git).
Harness tests: `npm test`; type check: `npm run lint`.

# Grammar pilot: lifecycle gate, reconciliation, and per-rule evidence

**Corpus:** `idiomoptima.grammar.pilot@1.0.0` (`seed-provisional`)  
**Engine under test:** IdiomOptima deterministic engine `0.2.0`  
**Scope:** grammar-only deterministic layer; `enableL1Support=false`, quotes protected, `maxPasses=3`.

> Provisional seed-corpus evidence only. These percentages validate the
> harness, lifecycle policy, and evidence gate. They are not real-world
> grammar-correction rates; a human-adjudicated corpus of real user texts is
> still required before production claims.

## Lifecycle gate versus ungated baseline (`minAutoApplyConfidence=0.95`)

| Metric | Ungated baseline | Lifecycle-gated | Change |
| --- | ---: | ---: | --- |
| Target issues | 70 | 71 | +1 mass-noun regression case |
| Fixed | 43 | 41 | −2 net (3 out-of-scope COLLOC fixes dropped, 1 ART fix kept) |
| Unfixed | 26 | 30 | +4 |
| Incorrect | 1 | 0 | −1 |
| Introduced edits | 2 | 0 | −2 |
| Gross deterministic resolution | 61.4% | 57.8% | −3.6 pts |
| Residual error burden | 41.4% | 42.3% | +0.9 pts |
| Net error reduction | 58.6% | 57.8% | −0.8 pts |
| Auto-apply precision | 93.5% | 100.0% | +6.5 pts |
| Introduced edit rate | 4.3% | 0.0% | −4.3 pts |
| Clean-control change rate | 0.0% | 0.0% | 0 |

Raw JSON reports: `reports/grammar-pilot-v1-baseline-095.json`,
`reports/grammar-pilot-v1-lifecycle-095.json`,
`reports/grammar-pilot-v1-reconciled-095.json` (local, ignored by git).

### Why coverage drops

- `STYLE`, `CONCISE`, and `COLLOC` are excluded from grammar-only
  auto-application. Three collocation edits on `dev-broad-sample-001`
  (`Body builders`, `Open AI`, `imaginary faculties`) now remain suggestions
  rather than applied fixes.
- `minAutoApplyConfidence=0.98` produces the same gated result as `0.95`:
  41 fixed, 30 unfixed, 0 incorrect, 0 introduced.

### Why precision rises to 100%

- The single incorrect edit on `holdout-mixed-001` (`conducts` where past
  `conducted` is required) is blocked by the past-time adverbial guard on
  `BC-SVA-SINGULAR-001`.
- The two introduced edits were mass-noun article deletions before attributive
  nouns; the `ART-MASS-001` guard preserves `a software engineer`-type phrases.
- Regex false positives fixed during reconciliation:
  - `AGR-SV-LOCAL-001` / `AGR-SV-FINDINGS-DEMO-001`: preserve the selected verb
    (`The findings indicates` → `The findings indicate`, not `demonstrate`).
  - `AGR-NEITHER-OF-001` / `AGR-NEITHER-OF-WERE-001`: split `are → is` and
    `were → was`, and stop `AGR-SV-PLURAL-*` rules from reversing them
    (`Neither of the models was accurate` no longer oscillates with `were`).
  - `PREP-MENTION-ABOUT-001`: noun phrase `a/no mention about` keeps its
    preposition; only the verb `mention about` is pruned.
  - `EMBED-QUESTION-INVERSION-002`: supports a subject followed by a
    participial predicate (`why was the reaction delayed`).
  - `BC-PREP-GOOD-AT-001`: keeps the gerund (`good in writing` → `good at
    writing`, not `good at`).

## Rule-source reconciliation

- Authoritative pack: `src/engine/rules.ts`, `src/engine/conditionals.ts`
  (analyser; re-exports conditional rule metadata from `rules.ts`), and
  `src/engine/broadCoverageRules.ts`.
- Conflicting cross-module duplicate ids: **0** (was 9).
- Dead rule `COND-1ST-PROT-WILL-001` (no analyser emitted it; first-conditional
  protasis is handled by `COND-FUTURE-PROT-*`) removed. Canonical pack: **282**
  rules (`stable 160 · candidate 64 · experimental 58`).
- Legacy `grammar_rules.json` (23 rules) is not loaded by the engine; its
  missing ids are documented in `docs/RULE_LEDGER.md`.
- Legacy `grammar_test_suite.json` rule ids are aliased to canonical ids in the
  ledger; `ART-COUNT-001` remains a documented backlog case (no deterministic
  missing-article rule) and `any` is a meta loop-check case.

## Per-rule evidence harness

`npm run rules:evidence` runs every rule's positive and negative examples
through the real engine and judges the rule's **own** contribution:

- Certified rules (`stable` / `candidate`): **0 gaps**.
- Experimental rules: 1 gap — `TNS-HARMONY-001` does not fire on its own
  positive example (suggestion-only, `autoApply: false`).
- Out-of-scope category rules (`STYLE`, `CONCISE`, `COLLOC`) are verified to
  stay suggestion-only; any auto-application would fail the gate.
- All **282** rules carry positive and negative examples.

Reports and generated docs:

- `docs/RULE_LEDGER.md` — lifecycle, source reconciliation, coverage.
- `docs/RULE_EVIDENCE.md` — per-rule example evidence verdicts.
- `docs/GRAMMAR_EVALUATION_CONTRACT.md` — scoring and labeling contract.

## Remaining gaps before broader promotion

- Category weaknesses on the seed pilot: `TNS` 0/5, `SYN` 1/6, `PRON` 1/5,
  `WORD` 2/6, `ART` 1/3 fixed (before this reconciliation's test coverage).
- 269 of 282 rules still lack an official suite case; their evidence is the
  example harness plus test references, not a human-adjudicated corpus.
- A fresh corpus of real user texts with human adjudication is required before
  performance claims or broad promotion beyond provisional evidence.

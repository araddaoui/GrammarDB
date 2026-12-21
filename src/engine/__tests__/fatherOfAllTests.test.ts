import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IdiomOptimaEngine } from '../engine';
import { EngineConfig, EngineResult } from '../types';
import {
  ADVERSARIAL_PASSAGE,
  ADVERSARIAL_PASSAGE_EXPECTED,
} from './fixtures/adversarialPassage';
import {
  FATHER_ATTRIBUTION,
  FATHER_CASES,
  FATHER_EXTRA_CONTROLS,
  FATHER_SCALE_CASES,
  FATHER_SUGGESTIONS,
  FatherCase,
} from './fixtures/fatherOfAllTests';

const engine = new IdiomOptimaEngine();

const DEFAULT: EngineConfig = { mode: 'autoApply' };
const run = (text: string, config: EngineConfig = DEFAULT): EngineResult =>
  engine.process(text, config);

const describe = (testCase: FatherCase): string =>
  `${testCase.id}\n  source: ${JSON.stringify(testCase.source)}\n  wanted: ${JSON.stringify(testCase.target)}`;

const appliedRules = (result: EngineResult): string =>
  result.appliedCandidates
    .map((c) => `${c.ruleId}: ${JSON.stringify(c.original)} -> ${JSON.stringify(c.replacement)}`)
    .join(' | ') || '(none)';

// ---------------------------------------------------------------------------
// 1. Golden direction: every held-out source reaches its target.
// ---------------------------------------------------------------------------

test('father: held-out corpus reaches every golden target', () => {
  const failures: string[] = [];
  for (const testCase of FATHER_CASES) {
    const result = run(testCase.source);
    if (result.outputText !== testCase.target) {
      failures.push(
        `${describe(testCase)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${appliedRules(result)}`
      );
    }
  }
  assert.deepEqual(
    failures,
    [],
    `${failures.length}/${FATHER_CASES.length} golden cases failed:\n\n${failures.join('\n\n')}`
  );
});

// ---------------------------------------------------------------------------
// 2. Precision / fixed point: every target is correct prose already and must
//    not receive even one applied edit under the default confidence (0.95).
// ---------------------------------------------------------------------------

test('father: every target is a fixed point with zero applied edits', () => {
  const failures: string[] = [];
  for (const testCase of FATHER_CASES) {
    const result = run(testCase.target);
    if (result.outputText !== testCase.target || result.appliedCandidates.length > 0) {
      failures.push(
        `${describe(testCase)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${appliedRules(result)}`
      );
    }
  }
  assert.deepEqual(
    failures,
    [],
    `${failures.length}/${FATHER_CASES.length} targets were edited:\n\n${failures.join('\n\n')}`
  );
});

// ---------------------------------------------------------------------------
// 3. Idempotence: a second full pass over a corrected source changes nothing.
// ---------------------------------------------------------------------------

test('father: every source converges in one pass and is idempotent', () => {
  const failures: string[] = [];
  for (const testCase of FATHER_CASES) {
    const first = run(testCase.source);
    const second = run(first.outputText);
    if (second.outputText !== first.outputText || second.appliedCandidates.length > 0) {
      failures.push(
        `${describe(testCase)}\n  first: ${JSON.stringify(first.outputText)}\n  second: ${JSON.stringify(second.outputText)}\n  second rules: ${appliedRules(second)}`
      );
    }
  }
  assert.deepEqual(
    failures,
    [],
    `${failures.length}/${FATHER_CASES.length} cases were not idempotent:\n\n${failures.join('\n\n')}`
  );
});

// ---------------------------------------------------------------------------
// 4. Precision controls: lookalikes, dialect/notional agreement and protected
//    text must have no applied edits.
// ---------------------------------------------------------------------------

test('father: extra adversarial controls receive zero applied edits', () => {
  const failures: string[] = [];
  for (const sentence of FATHER_EXTRA_CONTROLS) {
    const result = run(sentence);
    if (result.outputText !== sentence || result.appliedCandidates.length > 0) {
      failures.push(
        `control: ${JSON.stringify(sentence)}\n  actual: ${JSON.stringify(result.outputText)}\n  rules: ${appliedRules(result)}`
      );
    }
  }
  assert.deepEqual(failures, [], failures.join('\n\n'));
});

// ---------------------------------------------------------------------------
// 5. Suggestion-only collocations remain unchanged and still advise.
// ---------------------------------------------------------------------------

test('father: out-of-scope collocation fixes remain suggestions', () => {
  for (const suggestion of FATHER_SUGGESTIONS) {
    const result = run(suggestion.source);
    assert.equal(
      result.outputText,
      suggestion.source,
      `${suggestion.id} was auto-applied:\n  ${appliedRules(result)}`
    );
    assert.ok(
      result.suggestedCandidates.some(
        (candidate) =>
          candidate.ruleId === suggestion.ruleId &&
          candidate.replacement === suggestion.replacement
      ),
      `${suggestion.id} did not offer ${suggestion.ruleId} -> ${JSON.stringify(suggestion.replacement)}; got ${JSON.stringify(
        result.suggestedCandidates.map((c) => `${c.ruleId}:${c.replacement}`)
      )}`
    );
  }
});

// ---------------------------------------------------------------------------
// 6. Attribution: representative edits are owned by the intended rule.
// ---------------------------------------------------------------------------

test('father: representative edits carry the intended rule attribution', () => {
  const failures: string[] = [];
  for (const [source, ruleId] of FATHER_ATTRIBUTION) {
    const result = run(source);
    if (!result.appliedCandidates.some((candidate) => candidate.ruleId === ruleId)) {
      failures.push(
        `${JSON.stringify(source)}\n  expected rule: ${ruleId}\n  actual rules: ${appliedRules(result)}`
      );
    }
  }
  assert.deepEqual(failures, [], failures.join('\n\n'));
});

// ---------------------------------------------------------------------------
// 7. Protected spans: quotes, URLs, code, footnotes and Unicode survive.
// ---------------------------------------------------------------------------

test('father: protected spans are byte-identical after a run', () => {
  const protectedInputs = [
    'The author wrote, "The results is always bad."',
    "She said, 'I have went through the same problem.'",
    'The author wrote, "These results does not supports the theory."',
    'The author wrote, "The results does not supports the theory."',
    'See https://example.com/a_b?x=1 for details.',
    'The finding[^1] was replicated.',
    'Run `p < 0.05` before reporting.',
    'The model, described in [12], is robust.',
    'The team\u2019s analysis\u2014though preliminary\u2014was sound.',
    'These results do not support the theory.',
  ];
  for (const input of protectedInputs) {
    const result = run(input);
    assert.equal(result.outputText, input, `protected input changed: ${JSON.stringify(input)}`);
    assert.equal(
      result.appliedCandidates.length,
      0,
      `protected input received applied edits: ${appliedRules(result)}`
    );
  }
});

// ---------------------------------------------------------------------------
// 8. Determinism: repeated runs produce identical text and rule order.
// ---------------------------------------------------------------------------

test('father: repeated runs are deterministic', () => {
  const input =
    'However I disagree. The results is bad, and a little books is here. A good news is always welcome.';
  const expected =
    'However, I disagree. The results are bad, and a few books are here. Good news is always welcome.';
  const outputs = new Set<string>();
  const ruleSequences = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const result = run(input);
    outputs.add(result.outputText);
    ruleSequences.add(result.appliedCandidates.map((c) => c.ruleId).join('>'));
  }
  assert.equal(outputs.size, 1, `multiple outputs: ${JSON.stringify([...outputs])}`);
  assert.equal(ruleSequences.size, 1, `multiple rule sequences: ${JSON.stringify([...ruleSequences])}`);
  assert.equal([...outputs][0], expected);
});

// ---------------------------------------------------------------------------
// 9. Scale: a multi-hundred-sentence document is corrected, stable and fast.
// ---------------------------------------------------------------------------

test('father: scale document is corrected, stable and within budget', () => {
  const repeats = 20;
  const source = Array.from({ length: repeats }, () =>
    FATHER_SCALE_CASES.map(([input]) => input).join('\n')
  ).join('\n');
  const expected = Array.from({ length: repeats }, () =>
    FATHER_SCALE_CASES.map(([, target]) => target).join('\n')
  ).join('\n');
  const started = Date.now();
  const result = run(source);
  const elapsedMs = Date.now() - started;
  assert.equal(
    result.outputText,
    expected,
    `scale document mismatch (first 500 chars):\nactual:   ${JSON.stringify(
      result.outputText.slice(0, 500)
    )}\nexpected: ${JSON.stringify(expected.slice(0, 500))}`
  );
  assert.ok(
    result.sentencesCount >= repeats * FATHER_SCALE_CASES.length,
    `unexpected sentence count: ${result.sentencesCount}`
  );
  assert.ok(elapsedMs < 60_000, `scale run took ${elapsedMs}ms, budget is 60000ms`);
  const second = run(result.outputText);
  assert.equal(second.outputText, result.outputText);
  assert.equal(second.appliedCandidates.length, 0, appliedRules(second));
});

// ---------------------------------------------------------------------------
// 10. Pathological inputs: no throws, stable second pass, no Unicode damage.
// ---------------------------------------------------------------------------

test('father: pathological inputs never throw and are stable', () => {
  const longToken = 'a'.repeat(2000);
  const inputs = [
    '',
    '   ',
    'word',
    longToken,
    'Hello\r\nWorld',
    'Hello\n\nWorld',
    '...!!!???',
    '\u4f60\u597d\uff0c\u4e16\u754c\u3002',
  ];
  for (const input of inputs) {
    let first: EngineResult | undefined;
    assert.doesNotThrow(() => {
      first = run(input);
    }, `threw on ${JSON.stringify(input.slice(0, 40))}`);
    assert.ok(first);
    assert.equal(typeof first.outputText, 'string');
    const second = run(first.outputText);
    assert.equal(second.outputText, first.outputText, `not stable on ${JSON.stringify(input.slice(0, 40))}`);
    assert.equal(second.appliedCandidates.length, 0);
  }
  assert.equal(run('').outputText, '');
  assert.equal(run(longToken).outputText, longToken);
  assert.equal(run('\u4f60\u597d\uff0c\u4e16\u754c\u3002').outputText, '\u4f60\u597d\uff0c\u4e16\u754c\u3002');
});

// ---------------------------------------------------------------------------
// 11. Full integration: the 50-sentence adversarial passage still matches its
//     golden output and remains a fixed point.
// ---------------------------------------------------------------------------

test('father: full adversarial passage is corrected and is a fixed point', () => {
  const result = run(ADVERSARIAL_PASSAGE);
  assert.equal(result.outputText, ADVERSARIAL_PASSAGE_EXPECTED);
  const second = run(ADVERSARIAL_PASSAGE_EXPECTED);
  assert.equal(second.outputText, ADVERSARIAL_PASSAGE_EXPECTED);
  assert.equal(second.appliedCandidates.length, 0, appliedRules(second));
});

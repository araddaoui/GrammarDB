import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { decideAutoApply, isGrammarOnlyCategory } from '../autoApplyPolicy';
import { CorrectionCandidate, EngineConfig, Rule } from '../types';

const config: EngineConfig = { mode: 'autoApply', minAutoApplyConfidence: 0.95 };

function rule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: 'TEST-RULE-001',
    category: 'AGR',
    tier: 'tier2-syntax',
    status: 'stable',
    priority: 90,
    description: 'test rule',
    match: { type: 'morphosyntactic_pattern', relation: 'test' },
    replacement: { type: 'test' },
    confidence: 0.98,
    autoApply: true,
    enabled: true,
    requires: [],
    guards: [],
    examples: {
      positive: [{ input: 'The dogs is here.', expected: 'The dogs are here.' }],
      negative: [{ input: 'The dogs are here.', expected: 'The dogs are here.' }],
    },
    ...overrides,
  };
}

function candidate(overrides: Partial<CorrectionCandidate> = {}): CorrectionCandidate {
  return {
    ruleId: 'TEST-RULE-001',
    start: 9,
    end: 11,
    original: 'is',
    replacement: 'are',
    confidence: 0.98,
    category: 'AGR',
    rationale: 'test',
    ...overrides,
  };
}

test('stable, grammar-only, example-backed rules are eligible', () => {
  assert.deepEqual(decideAutoApply(rule(), candidate(), config, 0.95), {
    eligible: true,
    reason: null,
  });
});

test('experimental rules never auto-apply', () => {
  const decision = decideAutoApply(rule({ status: 'experimental' }), candidate(), config, 0.95);
  assert.equal(decision.eligible, false);
  assert.equal(decision.reason, 'rule-not-certified');
});

test('evidence-backed candidate rules may auto-apply', () => {
  assert.deepEqual(decideAutoApply(rule({ status: 'candidate' }), candidate(), config, 0.95), {
    eligible: true,
    reason: null,
  });
});

test('deprecated rules never auto-apply', () => {
  const decision = decideAutoApply(rule({ status: 'deprecated' }), candidate(), config, 0.95);
  assert.equal(decision.eligible, false);
  assert.equal(decision.reason, 'rule-deprecated');
});

test('style, concision, and collocation are outside the grammar-only scope', () => {
  for (const category of ['STYLE', 'CONCISE', 'COLLOC']) {
    const decision = decideAutoApply(
      rule({ category }),
      candidate({ category }),
      config,
      0.95
    );
    assert.equal(decision.eligible, false, category);
    assert.equal(decision.reason, 'out-of-scope-category', category);
    assert.equal(isGrammarOnlyCategory(category), false, category);
  }
  for (const category of ['AGR', 'TNS', 'PUN', 'SPELL', 'ART', 'SYN', 'PREP']) {
    assert.equal(isGrammarOnlyCategory(category), true, category);
  }
});

test('rules without negative or positive examples are held back', () => {
  const noNegative = decideAutoApply(
    rule({ examples: { positive: [{ input: 'a', expected: 'b' }], negative: [] } }),
    candidate(),
    config,
    0.95
  );
  assert.equal(noNegative.reason, 'missing-negative-examples');

  const noPositive = decideAutoApply(
    rule({ examples: { positive: [], negative: [{ input: 'a', expected: 'a' }] } }),
    candidate(),
    config,
    0.95
  );
  assert.equal(noPositive.reason, 'missing-positive-examples');
});

test('confidence, mode, tier, and opt-outs are enforced', () => {
  assert.equal(
    decideAutoApply(rule(), candidate({ confidence: 0.94 }), config, 0.95).reason,
    'below-confidence-threshold'
  );
  assert.equal(
    decideAutoApply(rule(), candidate(), { ...config, mode: 'suggest' }, 0.95).reason,
    'mode-not-auto-apply'
  );
  assert.equal(
    decideAutoApply(rule({ tier: 'tier3-discourse' }), candidate(), config, 0.95).reason,
    'discourse-tier'
  );
  assert.equal(
    decideAutoApply(rule({ autoApply: false }), candidate(), config, 0.95).reason,
    'rule-opted-out'
  );
  assert.equal(
    decideAutoApply(rule({ action: 'suggest' }), candidate(), config, 0.95).reason,
    'suggestion-only'
  );
  assert.equal(
    decideAutoApply(rule({ enabled: false }), candidate(), config, 0.95).reason,
    'rule-disabled'
  );
});

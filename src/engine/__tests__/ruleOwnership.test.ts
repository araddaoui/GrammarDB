import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildCanonicalRulePack } from '../canonicalPack';
import { IdiomOptimaEngine } from '../engine';
import { effectiveRuleStatus } from '../ruleLifecycle';
import { OWNERSHIP_PAIRS, OWNERSHIP_PRIORITIES } from '../ruleOwnership';
import { EngineConfig } from '../types';

const engine = new IdiomOptimaEngine();
const rules = new Map(buildCanonicalRulePack().rules.map((rule) => [rule.id, rule]));
const autoConfig: EngineConfig = { mode: 'autoApply' };

test('rule ownership: specific owner outranks every generic fallback', () => {
  for (const pair of OWNERSHIP_PAIRS) {
    const owner = rules.get(pair.owner);
    const fallback = rules.get(pair.fallback);
    assert.ok(owner, `missing owner rule ${pair.owner}`);
    assert.ok(fallback, `missing fallback rule ${pair.fallback}`);
    assert.ok(
      (owner.priority ?? 0) > (fallback.priority ?? 0),
      `${pair.owner} (${owner.priority}) must outrank ${pair.fallback} (${fallback.priority}): ${pair.reason}`
    );
    assert.notEqual(
      effectiveRuleStatus(owner),
      'experimental',
      `${pair.owner} must be certified to own auto-applied edits`
    );
  }
});

test('rule ownership: canonical pack priorities match the declared overrides', () => {
  for (const [ruleId, priority] of Object.entries(OWNERSHIP_PRIORITIES)) {
    assert.equal(rules.get(ruleId)?.priority, priority, `priority drift on ${ruleId}`);
  }
});

test('rule ownership: conditional would-have never emits would + base', () => {
  const cases = [
    'If I would have more time, I would write a longer paper.',
    'If I would have known, I would have told you.',
    'If she would need more time, she would ask.',
    'If they would go home, we would begin.',
  ];
  for (const input of cases) {
    const result = engine.process(input, autoConfig);
    const bogus = result.candidates.filter(
      (candidate) =>
        candidate.ruleId === 'COND-IF-WOULD-BASE-001' && /haved\b/i.test(candidate.replacement)
    );
    assert.equal(bogus.length, 0, `bogus conditional candidate on "${input}"`);
    assert.ok(result.outputText.includes('had') || result.outputText.includes('needed') || result.outputText.includes('went'));
  }
});

test('rule ownership: distributive each-of rules own are/were/have concord', () => {
  const cases: Array<[string, string, string]> = [
    ['Each of the authors are invited.', 'Each of the authors is invited.', 'AGR-EACH-OF-ARE-001'],
    ['Each of the authors were invited.', 'Each of the authors was invited.', 'AGR-EACH-OF-WERE-001'],
    ['Each of the authors have signed.', 'Each of the authors has signed.', 'AGR-EACH-OF-001'],
    ['Each of the participants have been invited.', 'Each of the participants has been invited.', 'AGR-EACH-OF-001'],
  ];
  for (const [input, expected, owner] of cases) {
    const result = engine.process(input, autoConfig);
    assert.equal(result.outputText, expected);
    assert.deepEqual(
      result.appliedCandidates.map((candidate) => candidate.ruleId),
      [owner],
      `unexpected owner for "${input}"`
    );
  }
});

test('rule ownership: specific families win their passage-55 overlaps', () => {
  const cases: Array<[string, string]> = [
    ['Neither the students nor the supervisor were aware of the problem.', 'AGR-NEITHER-NOR-001'],
    ['The equipment is broke.', 'MODAL-PERF-IRREG-BROKE-001'],
    ['There is several reasons for this.', 'AGR-THERE-IS-PLUR-001'],
    ['She asked where was the library.', 'EMBED-QUESTION-REPORTED-001'],
    ['He is not enough qualified.', 'WORD-ORDER-NOT-ENOUGH-001'],
  ];
  for (const [input, expectedRule] of cases) {
    const result = engine.process(input, autoConfig);
    assert.ok(
      result.appliedCandidates.some((candidate) => candidate.ruleId === expectedRule),
      `expected ${expectedRule} to own "${input}"; got ${result.appliedCandidates
        .map((candidate) => candidate.ruleId)
        .join(', ')}`
    );
  }
});

test('rule ownership: proximity reversal and subordinate-clause controls stay untouched', () => {
  const controls = [
    'Neither the supervisor nor the students were aware of the problem.',
    'Neither the students nor the supervisors were aware of the problem.',
    'Although the plan was costly, the board approved it.',
    'Although he was tired, he continued.',
    'Because it rained, we stayed home.',
    'He is not qualified enough.',
  ];
  for (const input of controls) {
    const result = engine.process(input, autoConfig);
    assert.equal(result.outputText, input, `control changed: ${input}`);
    assert.equal(result.appliedCandidates.length, 0, `control edited: ${input}`);
  }
});

test('rule ownership: SYN-FRAGMENT-001 restraint examples are distinct and cover subordinate openers', () => {
  const negatives = (rules.get('SYN-FRAGMENT-001')?.examples?.negative ?? []).map((e) => e.input);
  assert.equal(new Set(negatives).size, negatives.length, 'duplicate negative examples');
  assert.ok(negatives.some((n) => n.startsWith('Although ')));
  assert.ok(negatives.some((n) => n.startsWith('Because ')));
});

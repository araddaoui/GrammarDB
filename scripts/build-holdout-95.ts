import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { computeTextHunks } from '../src/evaluation/diff';
import { parseGrammarCorpus } from '../src/evaluation/corpus';
import { runGrammarEvaluation } from '../src/evaluation/runner';
import { evaluateRuleGate } from '../src/evaluation/gate';
import { IdiomOptimaEngine } from '../src/engine/engine';
import { GrammarCategory, GrammarGoldCase, GrammarStratum } from '../src/evaluation/types';

/**
 * Held-out 100-sentence adversarial suite spanning the twelve error families
 * hardened in the complex-agreement, L1-transfer, laboratory-outage, and
 * committee-budget passages. Targets are independently authored (not derived
 * from engine output); gold spans are derived from the authored input/target
 * diff. Fifteen clean sentences guard restraint.
 */
interface FamilySpec {
  stratum: GrammarStratum;
  category: GrammarCategory;
  pairs: Array<[string, string]>;
}

const FAMILIES: FamilySpec[] = [
  {
    stratum: 'grammar', category: 'AGR',
    pairs: [
      ['She is one of the engineers who was consulted last week.', 'She is one of the engineers who were consulted last week.'],
      ['He is one of the reviewers who has objected to the draft.', 'He is one of the reviewers who have objected to the draft.'],
      ['They are one of the teams that was invited to present.', 'They are one of the teams that were invited to present.'],
      ['I am one of the students who was affected by the closure.', 'I am one of the students who were affected by the closure.'],
      ['She is the only one of the interns who have finished the module.', 'She is the only one of the interns who has finished the module.'],
      ['He is the only one of us who are certified to operate the press.', 'He is the only one of us who is certified to operate the press.'],
      ['She is the only one of the authors who were present at the signing.', 'She is the only one of the authors who was present at the signing.'],
      ['This is the only one of the samples that have passed inspection.', 'This is the only one of the samples that has passed inspection.'],
    ],
  },
  {
    stratum: 'grammar', category: 'AGR',
    pairs: [
      ['Two-thirds of the datasets was corrupted during the transfer.', 'Two-thirds of the datasets were corrupted during the transfer.'],
      ['Half of the interviews was recorded without consent.', 'Half of the interviews were recorded without consent.'],
      ['Most of the findings was published in a single issue.', 'Most of the findings were published in a single issue.'],
      ['One-third of the servers was offline on Monday morning.', 'One-third of the servers were offline on Monday morning.'],
      ['Some of the information are no longer accurate.', 'Some of the information is no longer accurate.'],
      ['A lot of the equipment are stored in the basement.', 'A lot of the equipment is stored in the basement.'],
      ['Most of the research are funded by the same grant.', 'Most of the research is funded by the same grant.'],
      ['Part of the furniture are damaged beyond repair.', 'Part of the furniture is damaged beyond repair.'],
    ],
  },
  {
    stratum: 'grammar', category: 'SYN',
    pairs: [
      ['He asked if could I review the contract before Friday.', 'He asked if I could review the contract before Friday.'],
      ['She wondered whether would they accept the revised schedule.', 'She wondered whether they would accept the revised schedule.'],
      ['The chair asked if should we postpone the vote.', 'The chair asked if we should postpone the vote.'],
      ['Nobody knew whether could the team finish on time.', 'Nobody knew whether the team could finish on time.'],
      ['They wondered whether did the auditors approve the accounts.', 'They wondered whether the auditors approved the accounts.'],
      ['He asked whether did the train leave from platform three.', 'He asked whether the train left from platform three.'],
      ['She wondered if does the committee meet in private.', 'She wondered if the committee meets in private.'],
      ['We asked whether do the samples meet the standard.', 'We asked whether the samples meet the standard.'],
    ],
  },
  {
    stratum: 'grammar', category: 'TNS',
    pairs: [
      ['If she had of checked the figures, the error would have been caught.', 'If she had checked the figures, the error would have been caught.'],
      ['They would have of left earlier had the road been open.', 'They would have left earlier had the road been open.'],
      ['The survey was been conducted across three regions.', 'The survey was conducted across three regions.'],
      ['The minutes were been approved without discussion.', 'The minutes were approved without discussion.'],
      ['The findings are consisted of four separate tables.', 'The findings consist of four separate tables.'],
      ['The committee is consisted of five elected members.', 'The committee consists of five elected members.'],
      ['He laid down on the bench after the shift.', 'He lay down on the bench after the shift.'],
      ['The folders have laid on the shelf since Tuesday.', 'The folders have lain on the shelf since Tuesday.'],
      ['She laid down for an hour before the meeting.', 'She lay down for an hour before the meeting.'],
      ['The cables have laid there since the renovation began.', 'The cables have lain there since the renovation began.'],
    ],
  },
  {
    stratum: 'grammar', category: 'SYN',
    pairs: [
      ['She turned off it before leaving the laboratory.', 'She turned it off before leaving the laboratory.'],
      ['He picked up it from the floor and filed it.', 'He picked it up from the floor and filed it.'],
      ['They called off it at the last minute.', 'They called it off at the last minute.'],
      ['The technician switched on it at seven o’clock.', 'The technician switched it on at seven o’clock.'],
      ['She handed in it after the deadline.', 'She handed it in after the deadline.'],
      ['He put down it carefully on the desk.', 'He put it down carefully on the desk.'],
    ],
  },
  {
    stratum: 'grammar', category: 'SYN',
    pairs: [
      ['The climate of Tunisia is hotter than Wyoming.', 'The climate of Tunisia is hotter than that of Wyoming.'],
      ['The grammar of Arabic is harder than English.', 'The grammar of Arabic is harder than that of English.'],
      ['The cost of housing is higher than Geneva.', 'The cost of housing is higher than that of Geneva.'],
      ['The population of the city is larger than the county.', 'The population of the city is larger than that of the county.'],
      ['The history of the museum is older than the college.', 'The history of the museum is older than that of the college.'],
      ['The size of the archive is smaller than the library.', 'The size of the archive is smaller than that of the library.'],
    ],
  },
  {
    stratum: 'grammar', category: 'SYN',
    pairs: [
      ['The study aims to identify the causes, analysing the patterns, and to propose fixes.', 'The study aims to identify the causes, to analyse the patterns, and to propose fixes.'],
      ['She is patient, hard-working, and has a lot of courage.', 'She is patient, hard-working, and courageous.'],
      ['He is careful, methodical, and has a lot of honesty.', 'He is careful, methodical, and honest.'],
      ['The results were clear, however the sample was small.', 'The results were clear; however, the sample was small.'],
      ['The funding was approved, therefore the work resumed.', 'The funding was approved; therefore, the work resumed.'],
      ['The draft was incomplete, moreover the data was missing.', 'The draft was incomplete; moreover, the data was missing.'],
      ['Being that the deadline was moved, the lecture was cancelled.', 'Because the deadline was moved, the lecture was cancelled.'],
      ['Being that the files were corrupted, the launch was delayed.', 'Because the files were corrupted, the launch was delayed.'],
    ],
  },
  {
    stratum: 'grammar', category: 'TNS',
    pairs: [
      ['When I will arrive, I will call you immediately.', 'When I arrive, I will call you immediately.'],
      ['When the team will finish, the report will be released.', 'When the team finishes, the report will be released.'],
      ['If it will rain tonight, we will move the event indoors.', 'If it rains tonight, we will move the event indoors.'],
      ['As soon as she will return, we will begin the audit.', 'As soon as she returns, we will begin the audit.'],
      ['Until the board will decide, no funds can be released.', 'Until the board decides, no funds can be released.'],
      ['After the inspector will leave, the doors will be sealed.', 'After the inspector leaves, the doors will be sealed.'],
    ],
  },
  {
    stratum: 'grammar', category: 'TNS',
    pairs: [
      ['I am knowing the answer to the last question.', 'I know the answer to the last question.'],
      ['She is believing the rumour about the merger.', 'She believes the rumour about the merger.'],
      ['We are understanding the new policy now.', 'We understand the new policy now.'],
      ['He is owning a small workshop near the station.', 'He owns a small workshop near the station.'],
      ['She is having a flat in the old quarter.', 'She has a flat in the old quarter.'],
      ['They are having a car that can seat six passengers.', 'They have a car that can seat six passengers.'],
    ],
  },
  {
    stratum: 'grammar', category: 'PRON',
    pairs: [
      ['Whomever wants a copy should register online.', 'Whoever wants a copy should register online.'],
      ['Whomever needs assistance may contact the office.', 'Whoever needs assistance may contact the office.'],
      ['Whomever applied for the grant must submit a report.', 'Whoever applied for the grant must submit a report.'],
      ['I will send the file to whoever need it today.', 'I will send the file to whoever needs it today.'],
      ['Please give the badge to whoever want to enter.', 'Please give the badge to whoever wants to enter.'],
      ['The prize goes to whoever have completed the course.', 'The prize goes to whoever has completed the course.'],
    ],
  },
  {
    stratum: 'grammar', category: 'PRON',
    pairs: [
      ['She is the colleague which I mentioned yesterday.', 'She is the colleague who I mentioned yesterday.'],
      ['He is the technician which repaired the pump.', 'He is the technician who repaired the pump.'],
      ['This is the article whose I recommended to the class.', 'This is the article which I recommended to the class.'],
      ['That is the report whose the manager approved.', 'That is the report which the manager approved.'],
      ['The prize was shared between Sara and I.', 'The prize was shared between Sara and me.'],
      ['The committee thanked she and her assistant.', 'The committee thanked her and her assistant.'],
    ],
  },
  {
    stratum: 'mixed', category: 'SYN',
    pairs: [
      ['The proportion of applicants who qualify are small this year.', 'The proportion of applicants who qualify is small this year.'],
      ['The effectiveness of the new method depend on consistent training.', 'The effectiveness of the new method depends on consistent training.'],
      ['Either the editors or the reviewer are responsible for the delay.', 'Either the editors or the reviewer is responsible for the delay.'],
      ['Neither the method nor the samples was documented properly.', 'Neither the method nor the samples were documented properly.'],
      ['By the time we arrived, they had went home.', 'By the time we arrived, they had gone home.'],
      ['She has broke the record for the third time.', 'She has broken the record for the third time.'],
      ['The findings, which was unexpected, has been confirmed.', 'The findings, which were unexpected, have been confirmed.'],
    ],
  },
  {
    stratum: 'clean', category: 'SYN',
    pairs: [
      ['The proportion of students who struggle with grammar is higher than expected.', 'The proportion of students who struggle with grammar is higher than expected.'],
      ['She is one of the researchers who were cited most often.', 'She is one of the researchers who were cited most often.'],
      ['He is the only one of them who has published widely.', 'He is the only one of them who has published widely.'],
      ['Two-thirds of the participants were women.', 'Two-thirds of the participants were women.'],
      ['Some of the information is outdated, and a lot of the equipment is broken.', 'Some of the information is outdated, and a lot of the equipment is broken.'],
      ['He asked if I could help, and she wondered whether they agreed.', 'He asked if I could help, and she wondered whether they agreed.'],
      ['If I had known, I would have stayed.', 'If I had known, I would have stayed.'],
      ['He lay down on the sofa yesterday, and the papers have lain there since.', 'He lay down on the sofa yesterday, and the papers have lain there since.'],
      ['She carried it out carefully, and he picked it up from the floor.', 'She carried it out carefully, and he picked it up from the floor.'],
      ['The climate of Tunisia is hotter than that of Wyoming.', 'The climate of Tunisia is hotter than that of Wyoming.'],
      ['The test was difficult; however, it was fair, and the results were clear; therefore, we proceeded.', 'The test was difficult; however, it was fair, and the results were clear; therefore, we proceeded.'],
      ['When I arrive, I will call you, and if it rains we will stay.', 'When I arrive, I will call you, and if it rains we will stay.'],
      ['I know the answer, and she has a car.', 'I know the answer, and she has a car.'],
      ['Whoever wants the report should email me, and I will send it to whoever needs it.', 'Whoever wants the report should email me, and I will send it to whoever needs it.'],
      ['The teacher, along with her students, was late.', 'The teacher, along with her students, was late.'],
    ],
  },
];

const root = path.resolve(import.meta.dirname, '..');
const cases: GrammarGoldCase[] = [];
let index = 0;

for (const family of FAMILIES) {
  for (const pair of family.pairs) {
    const [input, expected] = pair;
    index++;
    const rawHunks = computeTextHunks(input, expected).sort(
      (a, b) => a.start - b.start || a.end - b.end
    );
    // Coalesce nearby diff hunks into one gold issue per local error cluster so
    // alignment artefacts do not split an engine edit across two gold spans.
    // Expand pure insertions over an adjacent anchor word to keep spans non-empty.
    const groups: Array<typeof rawHunks> = [];
    for (const h of rawHunks) {
      const last = groups[groups.length - 1];
      if (last && h.start - last[last.length - 1].end <= 4) {
        last.push(h);
      } else {
        groups.push([h]);
      }
    }
    const goldIssues = groups.map((group, i) => {
      let start = group[0].start;
      let end = group[group.length - 1].end;
      if (start === end) {
        let anchorEnd = start;
        while (anchorEnd < input.length && /\s/.test(input[anchorEnd])) anchorEnd++;
        while (anchorEnd < input.length && /[A-Za-z']/.test(input[anchorEnd])) anchorEnd++;
        if (anchorEnd > start) {
          end = anchorEnd;
        } else {
          while (start > 0 && /\s/.test(input[start - 1])) start--;
          while (start > 0 && /[A-Za-z']/.test(input[start - 1])) start--;
        }
      }
      let cursor = start;
      let accepted = '';
      for (const h of group) {
        accepted += input.slice(cursor, h.start) + h.replacement;
        cursor = Math.max(cursor, h.end);
      }
      accepted += input.slice(cursor, Math.max(end, cursor));
      return {
        id: `holdout95-i${String(index).padStart(3, '0')}-${i + 1}`,
        start,
        end: Math.max(end, start + 1),
        original: input.slice(start, Math.max(end, start + 1)),
        accepted: [accepted],
        category: family.category,
        severity: 'major' as const,
        note: `held-out family: ${family.stratum}`,
      };
    });
    cases.push({
      id: `idiomoptima.grammar.holdout95.case-${String(index).padStart(3, '0')}`,
      split: 'holdout',
      stratum: family.stratum,
      input,
      goldIssues,
      mustNotChange: [],
      expectedOutput: expected,
      source: 'seed:held-out-adversarial-suite',
      tags: ['held-out', family.stratum, family.category],
    });
  }
}

const corpus = {
  corpusId: 'idiomoptima.grammar.holdout95',
  version: '1.0.0',
  status: 'seed-provisional',
  description: 'Held-out 100-sentence adversarial suite across twelve error families, with fifteen clean restraint controls.',
  createdAt: '2026-12-25T00:00:00.000Z',
  cases,
};

const outPath = path.join(root, 'evaluation', 'corpora', 'grammar-holdout-95.v1.json');
writeFileSync(outPath, JSON.stringify(corpus, null, 2) + '\n', 'utf8');
const parsed = parseGrammarCorpus(corpus);
const report = runGrammarEvaluation(new IdiomOptimaEngine(), parsed);
const gate = evaluateRuleGate(report, { minResolution: 0.95, requireFixedPoint: true });
console.log(`holdout suite: ${cases.length} sentences, ${report.metrics.targetIssues} target issues`);
console.log(`resolution: ${report.metrics.grossDeterministicResolution !== null ? (report.metrics.grossDeterministicResolution * 100).toFixed(1) : 'n/a'}%, introduced=${report.metrics.introducedEdits}, clean-control-changed=${report.metrics.controlDocumentsChanged}`);
if (!gate.ok) {
  const bad = report.outcomes.filter((o) => o.residualErrors > 0 || o.fixedPoint === false);
  for (const o of bad) {
    console.error(`  FAIL ${o.caseId}: ${JSON.stringify(o.input)} -> ${JSON.stringify(o.actualOutput)} (expected ${JSON.stringify(o.expectedOutput)}) fixedPoint=${o.fixedPoint}`);
  }
  for (const v of gate.violations) console.error(`  GATE [${v.kind}] ${v.detail}`);
  process.exit(1);
}
console.log('95% held-out gate passed.');

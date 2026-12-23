/**
 * Laboratory outage passage supplied by the user on 2026-12-22/23.
 *
 * `LABORATORY_OUTAGE_INPUT` preserves the three original paragraphs.
 * `LABORATORY_OUTAGE_EXPECTED` pins the reviewed deterministic target.
 * `LABORATORY_OUTAGE_EDITS` pins all 24 net applied edits and rule attributions.
 * `LABORATORY_OUTAGE_CONTROLS` pins corrected sentences and restraint lookalikes.
 */

import { PassageEdit } from './passageHardening';

export const LABORATORY_OUTAGE_INPUT = `Neither of the senior engineers have completed there diagnostic report, even though the deadline passed two days ago. If I was in charge of the laboratory, I would insists that everyone submits they're findings before leaving the building. Every one of the servers in the basement need to be rebooted, and the data from the north wing are still missing.

Walking into the conference room, the projector flickered violently and shut itself down. Dr. Patel reminded the interns that they should of backed up the files before updating the software, which it was supposed to run overnight. The team discussed about the outage for nearly an hour, unable to decide weather to replace the router or wait for the technician who's van had broke down on the highway.

Barely had the meeting ended than the alarm begun ringing across the third floor. Less people attended the afternoon briefing then expected, mostly because the email had been send to the wrong distribution list. Although the manager looked tiredly, she spoke clear and calm, reassuring the staff that none of the archived records was lost. Between the three departments, the billing office took the longest to recover, and they're manager couldn't hardly believe how fast the backup kicked in.`;

export const LABORATORY_OUTAGE_EXPECTED = `Neither of the senior engineers has completed their diagnostic report, even though the deadline passed two days ago. If I were in charge of the laboratory, I would insist that everyone submit their findings before leaving the building. Every one of the servers in the basement needs to be rebooted, and the data from the north wing are still missing.

As the team walked into the conference room, the projector flickered violently and shut itself down. Dr. Patel reminded the interns that they should have backed up the files before updating the software, which was supposed to run overnight. The team discussed the outage for nearly an hour, unable to decide whether to replace the router or wait for the technician whose van had broken down on the highway.

Barely had the meeting ended when the alarm began ringing across the third floor. Fewer people attended the afternoon briefing than expected, mostly because the email had been sent to the wrong distribution list. Although the manager looked tired, she spoke clearly and calmly, reassuring the staff that none of the archived records was lost. Among the three departments, the billing office took the longest to recover, and their manager can hardly believe how fast the backup kicked in.`;

export const LABORATORY_OUTAGE_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-SINGULAR-001', original: "have", replacement: "has" },
  { ruleId: 'SPELL-THEIR-001', original: "there diagnostic", replacement: "their diagnostic" },
  { ruleId: 'COND-SUBJ-WERE-001', original: "If I was in charge", replacement: "If I were in charge" },
  { ruleId: 'TNS-AUX-BASE-001', original: "would insists", replacement: "would insist" },
  { ruleId: 'SUBJ-MAND-VERB-001', original: "submits", replacement: "submit" },
  { ruleId: 'SPELL-THEIR-001', original: "they're findings", replacement: "their findings" },
  { ruleId: 'AGR-EVERY-ONE-OF-NEEDS-001', original: "Every one of the servers in the basement need", replacement: "Every one of the servers in the basement needs" },
  { ruleId: 'SYN-DANG-PRES-PART-001', original: "Walking into the conference room", replacement: "As the team walked into the conference room" },
  { ruleId: 'MODAL-OF-001', original: "should of backed", replacement: "should have backed" },
  { ruleId: 'SYN-RESUMP-001', original: "which it was", replacement: "which was" },
  { ruleId: 'PREP-TRANS-001', original: "discussed about", replacement: "discussed" },
  { ruleId: 'WORD-WEATHER-WHETHER-001', original: "decide weather", replacement: "decide whether" },
  { ruleId: 'WORD-WHOS-WHOSE-001', original: "who's", replacement: "whose" },
  { ruleId: 'MODAL-PERF-IRREG-BROKE-001', original: "had broke", replacement: "had broken" },
  { ruleId: 'SYN-BARELY-WHEN-001', original: "Barely had the meeting ended than", replacement: "Barely had the meeting ended when" },
  { ruleId: 'TNS-PAST-BEGAN-001', original: "alarm begun ringing", replacement: "alarm began ringing" },
  { ruleId: 'DET-FEW-LITTLE-001', original: "Less people", replacement: "Fewer people" },
  { ruleId: 'DET-THAN-001', original: "then", replacement: "than" },
  { ruleId: 'SYN-PASSIVE-BASE-001', original: "send", replacement: "sent" },
  { ruleId: 'BC-ADV-COPULA-001', original: "looked tiredly", replacement: "looked tired" },
  { ruleId: 'BC-ADV-MANNER-001', original: "spoke clear and calm", replacement: "spoke clearly and calmly" },
  { ruleId: 'PREP-AMONG-THREE-001', original: "Between the three departments", replacement: "Among the three departments" },
  { ruleId: 'SPELL-THEIR-001', original: "they're manager", replacement: "their manager" },
  { ruleId: 'ADV-HARDLY-NOT-001', original: "couldn't hardly", replacement: "can hardly" },
];

/** Corrected sentences and clean lookalikes that must receive zero applied edits. */
export const LABORATORY_OUTAGE_CONTROLS: string[] = [
  "Neither of the senior engineers has completed their diagnostic report, even though the deadline passed two days ago.",
  "Although the manager looked tired, she spoke clearly and calmly, reassuring the staff that none of the archived records were lost.",
  "As the team walked into the conference room, the projector flickered violently and shut itself down.",
  "The data from the north wing are still missing.",
];

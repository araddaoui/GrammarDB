/**
 * Clean control passage supplied by the user on 2026-12-22/23.
 *
 * `CLEAN_CONTROL_INPUT` preserves the three original paragraphs.
 * `CLEAN_CONTROL_EXPECTED` pins the reviewed deterministic target.
 * `CLEAN_CONTROL_EDITS` pins all 0 net applied edits and rule attributions.
 * `CLEAN_CONTROL_CONTROLS` pins corrected sentences and restraint lookalikes.
 */

import { PassageEdit } from './passageHardening';

export const CLEAN_CONTROL_INPUT = `Neither of the senior engineers has completed their diagnostic report, even though the deadline passed two days ago. If I were in charge of the laboratory, I would insist that everyone submit their findings before leaving the building. Every one of the servers in the basement needs to be rebooted, and the data from the north wing is still missing.

As the team walked into the conference room, the projector flickered violently and shut itself down. Dr. Patel reminded the interns that they should have backed up the files before updating the software, which was supposed to run overnight. The team discussed the outage for nearly an hour, unable to decide whether to replace the router or wait for the technician whose van had broken down on the highway.

Barely had the meeting ended when the alarm began ringing across the third floor. Fewer people attended the afternoon briefing than expected, mostly because the email had been sent to the wrong distribution list. Although the manager looked tired, she spoke clearly and calmly, reassuring the staff that none of the archived records were lost. Among the three departments, the billing office took the longest to recover, and their manager could hardly believe how fast the backup kicked in.`;

export const CLEAN_CONTROL_EXPECTED = `Neither of the senior engineers has completed their diagnostic report, even though the deadline passed two days ago. If I were in charge of the laboratory, I would insist that everyone submit their findings before leaving the building. Every one of the servers in the basement needs to be rebooted, and the data from the north wing is still missing.

As the team walked into the conference room, the projector flickered violently and shut itself down. Dr. Patel reminded the interns that they should have backed up the files before updating the software, which was supposed to run overnight. The team discussed the outage for nearly an hour, unable to decide whether to replace the router or wait for the technician whose van had broken down on the highway.

Barely had the meeting ended when the alarm began ringing across the third floor. Fewer people attended the afternoon briefing than expected, mostly because the email had been sent to the wrong distribution list. Although the manager looked tired, she spoke clearly and calmly, reassuring the staff that none of the archived records were lost. Among the three departments, the billing office took the longest to recover, and their manager could hardly believe how fast the backup kicked in.`;

export const CLEAN_CONTROL_EDITS: PassageEdit[] = [

];

/** Corrected sentences and clean lookalikes that must receive zero applied edits. */
export const CLEAN_CONTROL_CONTROLS: string[] = [
  "Neither of the senior engineers has completed their diagnostic report, even though the deadline passed two days ago.",
  "Although the manager looked tired, she spoke clearly and calmly, reassuring the staff that none of the archived records were lost.",
  "As the team walked into the conference room, the projector flickered violently and shut itself down.",
];

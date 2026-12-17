/**
 * "Mother of all tests" fixture.
 *
 * One dense academic passage that exercises every rule family at once:
 * agreement/number, verb forms and conditionals, mandative subjunctive,
 * articles and countability, quantifiers and comparatives, dependent
 * prepositions, syntax (splice, fragment, inversion, relative, resumptive,
 * passive, parallelism), punctuation/spelling/possessive/concise prose,
 * protected spans and dialect/precision traps.
 *
 * Each case declares one of four tiers:
 *   - `auto`        the engine must apply the grammar correction automatically
 *   - `suggest`     the text must be left alone (a suggestion may be offered)
 *   - `nochange`    the text is already correct and must survive untouched
 *   - `out-of-scope` the change is style/concision, not grammar; it must stay a
 *                    suggestion and never be auto-applied
 *
 * The golden direction is `source -> target`. The fixed-point direction is
 * `target -> target`; a single change there is a regression, because the
 * engine would "correct" prose that is already correct.
 */

export type MotherTier = 'auto' | 'suggest' | 'nochange' | 'out-of-scope';

export interface MotherCase {
  /** Stable identifier used in failure messages. */
  id: string;
  /** Rule family the case is meant to exercise. */
  family: string;
  tier: MotherTier;
  source: string;
  target: string;
  note?: string;
}

export const MOTHER_CASES: MotherCase[] = [
  // -------------------------------------------------------------------------
  // 1. Agreement and number
  // -------------------------------------------------------------------------
  {
    id: 'agr-number-of',
    family: 'agreement',
    tier: 'auto',
    source: 'The number of participants were smaller than expected.',
    target: 'The number of participants was smaller than expected.',
    note: '"the number of" is a singular head; "a number of" is plural.',
  },
  {
    id: 'agr-each-of',
    family: 'agreement',
    tier: 'auto',
    source: 'Each of the researchers have a working hypothesis.',
    target: 'Each of the researchers has a working hypothesis.',
    note: 'Distributive "each" is singular.',
  },
  {
    id: 'agr-variety-of',
    family: 'agreement',
    tier: 'auto',
    source: 'A variety of methods was used, and the results were consistent.',
    target: 'A variety of methods were used, and the results were consistent.',
    note: 'Notional plural partitive head.',
  },
  {
    id: 'agr-analyses',
    family: 'agreement',
    tier: 'auto',
    source: 'The analyses was replicated, and the criterion were met.',
    target: 'The analyses were replicated, and the criterion was met.',
    note: 'Irregular plural and irregular singular both agree with the verb.',
  },
  {
    id: 'agr-results-suggests',
    family: 'agreement',
    tier: 'auto',
    source: 'The results suggests that the effect is robust.',
    target: 'The results suggest that the effect is robust.',
  },
  {
    id: 'agr-neither-nor',
    family: 'agreement',
    tier: 'auto',
    source: 'Neither the students nor the supervisor were ready.',
    target: 'Neither the students nor the supervisor was ready.',
    note: 'Nearest-subject agreement.',
  },
  {
    id: 'agr-distributive-fixed-point',
    family: 'agreement',
    tier: 'nochange',
    source: 'The manuscript comprises five sections, each of them has its own problems.',
    target: 'The manuscript comprises five sections, each of them has its own problems.',
  },

  // -------------------------------------------------------------------------
  // 2. Verb forms, conditionals, mandative subjunctive
  // -------------------------------------------------------------------------
  {
    id: 'verb-conditional-were',
    family: 'verb-form',
    tier: 'nochange',
    source: 'If the sample were larger, we would detect the effect.',
    target: 'If the sample were larger, we would detect the effect.',
  },
  {
    id: 'verb-conditional-was',
    family: 'verb-form',
    tier: 'auto',
    source: 'If I was you, I would revise the conclusion.',
    target: 'If I were you, I would revise the conclusion.',
    note: 'Counterfactual "if I were".',
  },
  {
    id: 'verb-infinitive-wrote',
    family: 'verb-form',
    tier: 'auto',
    source: 'She asked to wrote the summary.',
    target: 'She asked to write the summary.',
  },
  {
    id: 'verb-passive-wrote',
    family: 'verb-form',
    tier: 'auto',
    source: 'The report was wrote quickly.',
    target: 'The report was written quickly.',
  },
  {
    id: 'verb-committee-have',
    family: 'agreement',
    tier: 'auto',
    source: 'The committee have reached their decision.',
    target: 'The committee has reached its decision.',
    note: 'Institutional collective is singular.',
  },
  {
    id: 'mandative-committee-report',
    family: 'mandative',
    tier: 'auto',
    source: 'The committee requested that the report is submitted by Friday.',
    target: 'The committee requested that the report be submitted by Friday.',
    note: 'Mandative verb governs a base-form complement.',
  },
  {
    id: 'mandative-every-applicant',
    family: 'mandative',
    tier: 'auto',
    source: 'It is essential that every applicant submits a writing sample.',
    target: 'It is essential that every applicant submit a writing sample.',
    note: 'US mandative policy: base form after "essential that".',
  },
  {
    id: 'mandative-fixed-point',
    family: 'mandative',
    tier: 'nochange',
    source: 'The authors asked that the manuscript be proofread before submission.',
    target: 'The authors asked that the manuscript be proofread before submission.',
    note: 'An already-correct mandative must not become "is".',
  },
  {
    id: 'mandative-board',
    family: 'mandative',
    tier: 'auto',
    source: 'The board have asked that the proposal is revised.',
    target: 'The board has asked that the proposal be revised.',
  },

  // -------------------------------------------------------------------------
  // 3. Articles, mass nouns, quantifiers, comparatives
  // -------------------------------------------------------------------------
  {
    id: 'art-new-software',
    family: 'article',
    tier: 'auto',
    source: 'The team used a new software to analyze the data.',
    target: 'The team used new software to analyze the data.',
  },
  {
    id: 'quant-less-errors',
    family: 'quantifier',
    tier: 'auto',
    source: 'They found less errors than expected.',
    target: 'They found fewer errors than expected.',
  },
  {
    id: 'quant-amount-mistakes',
    family: 'quantifier',
    tier: 'auto',
    source: 'The amount of mistakes were surprising.',
    target: 'The number of mistakes was surprising.',
  },
  {
    id: 'agr-new-method',
    family: 'agreement',
    tier: 'auto',
    source: 'The new method are better than the old one.',
    target: 'The new method is better than the old one.',
  },
  {
    id: 'cmp-more-better',
    family: 'comparative',
    tier: 'auto',
    source: 'This option is more better than the previous design.',
    target: 'This option is better than the previous design.',
  },
  {
    id: 'art-a-unique',
    family: 'article',
    tier: 'nochange',
    source: 'She is a unique researcher and an honest scholar.',
    target: 'She is a unique researcher and an honest scholar.',
    note: 'Consonant sound before "unique"; silent h before "honest".',
  },
  {
    id: 'art-an-mri',
    family: 'article',
    tier: 'nochange',
    source: 'The lab purchased an MRI scanner and a European model.',
    target: 'The lab purchased an MRI scanner and a European model.',
  },

  // -------------------------------------------------------------------------
  // 4. Dependent prepositions and collocations
  // -------------------------------------------------------------------------
  {
    id: 'prep-comply-to',
    family: 'preposition',
    tier: 'auto',
    source: 'Researchers must comply to the guidelines.',
    target: 'Researchers must comply with the guidelines.',
  },
  {
    id: 'prep-depend-of',
    family: 'preposition',
    tier: 'auto',
    source: 'The findings depend of the sample size.',
    target: 'The findings depend on the sample size.',
  },
  {
    id: 'prep-capable-to',
    family: 'preposition',
    tier: 'auto',
    source: 'The authors were capable to replicate the study.',
    target: 'The authors were capable of replicating the study.',
  },
  {
    id: 'prep-insisted-in',
    family: 'preposition',
    tier: 'auto',
    source: 'They insisted in reporting every detail.',
    target: 'They insisted on reporting every detail.',
  },
  {
    id: 'prep-resulted-to',
    family: 'preposition',
    tier: 'auto',
    source: 'The intervention resulted to a significant improvement.',
    target: 'The intervention resulted in a significant improvement.',
  },
  {
    id: 'prep-consistent-to',
    family: 'preposition',
    tier: 'auto',
    source: 'The results are consistent to the hypothesis.',
    target: 'The results are consistent with the hypothesis.',
  },
  {
    id: 'colloc-composed-of',
    family: 'collocation',
    tier: 'nochange',
    source: 'The report is composed of three parts.',
    target: 'The report is composed of three parts.',
  },
  {
    id: 'colloc-comprises',
    family: 'collocation',
    tier: 'nochange',
    source: 'The manuscript comprises five sections.',
    target: 'The manuscript comprises five sections.',
    note: '"Comprises" already means "consists of"; no "of".',
  },

  // -------------------------------------------------------------------------
  // 5. Syntax
  // -------------------------------------------------------------------------
  {
    id: 'syn-comma-splice',
    family: 'syntax',
    tier: 'auto',
    source: 'The experiment failed, the team revised the protocol.',
    target: 'The experiment failed; the team revised the protocol.',
  },
  {
    id: 'syn-mid-sentence-case',
    family: 'syntax',
    tier: 'auto',
    source: 'Although the sample was small, The findings were consistent.',
    target: 'Although the sample was small, the findings were consistent.',
  },
  {
    id: 'syn-not-only-inversion',
    family: 'syntax',
    tier: 'auto',
    source: 'Not only he refused to comply, but also she presented a counterargument.',
    target: 'Not only did he refuse to comply, but she also presented a counterargument.',
  },
  {
    id: 'syn-human-which',
    family: 'syntax',
    tier: 'auto',
    source: 'The economist which advised the firm resigned.',
    target: 'The economist who advised the firm resigned.',
  },
  {
    id: 'syn-resumptive-who',
    family: 'syntax',
    tier: 'auto',
    source: 'The participants who they protested were heard.',
    target: 'The participants who protested were heard.',
  },
  {
    id: 'syn-list-parallel',
    family: 'syntax',
    tier: 'auto',
    source: 'The team analyzed the data, and publishing the results.',
    target: 'The team analyzed the data and published the results.',
  },
  {
    id: 'syn-clause-relative-which',
    family: 'syntax',
    tier: 'nochange',
    source: 'The article was written by two authors, which improved the field.',
    target: 'The article was written by two authors, which improved the field.',
    note: 'The comma-"which" clause refers to the event, not the authors.',
  },
  {
    id: 'syn-human-which-fixed-point',
    family: 'syntax',
    tier: 'nochange',
    source: 'The authors examined the intervention, which improved retention.',
    target: 'The authors examined the intervention, which improved retention.',
    note: 'Antecedent is the intervention, not the nearby authors.',
  },
  {
    id: 'syn-dangling-rewrite',
    family: 'syntax',
    tier: 'auto',
    source: 'Walking through the corridor, the paintings caught my attention.',
    target: 'As we walked through the corridor, the paintings caught my attention.',
    note: 'Certified dangling-participle rewrite: infer the agent and restore a finite temporal clause.',
  },
  {
    id: 'syn-fragment-left',
    family: 'syntax',
    tier: 'nochange',
    source: 'The conclusions remain tentative. Because the sample was small.',
    target: 'The conclusions remain tentative. Because the sample was small.',
    note: 'Deliberately authorial fragment; do not merge.',
  },

  // -------------------------------------------------------------------------
  // 6. Punctuation, spelling, possessive, concise prose
  // -------------------------------------------------------------------------
  {
    id: 'spell-a-lot',
    family: 'spelling',
    tier: 'auto',
    source: 'The results were alot more variable than expected.',
    target: 'The results were a lot more variable than expected.',
  },
  {
    id: 'poss-writer-brain',
    family: 'possessive',
    tier: 'auto',
    source: 'The writer brain struggles with long sentences.',
    target: "The writer's brain struggles with long sentences.",
  },
  {
    id: 'poss-childrens',
    family: 'possessive',
    tier: 'auto',
    source: 'The childrens books were donated.',
    target: "The children's books were donated.",
  },
  {
    id: 'concise-delve',
    family: 'concise',
    tier: 'out-of-scope',
    source: 'The authors delve into the implications of their findings.',
    target: 'The authors examine the implications of their findings.',
  },
  {
    id: 'concise-pivotal',
    family: 'concise',
    tier: 'out-of-scope',
    source: 'The intervention played a pivotal role in reducing dropout rates.',
    target: 'The intervention helped reduce dropout rates.',
  },
  {
    id: 'concise-etc',
    family: 'concise',
    tier: 'out-of-scope',
    source: 'The survey measured variables such as age, income, and education, etc.',
    target: 'The survey measured variables such as age, income, and education.',
  },
  {
    id: 'concise-in-order-to',
    family: 'concise',
    tier: 'out-of-scope',
    source: 'In order to improve accuracy, the team recalibrated the instrument.',
    target: 'To improve accuracy, the team recalibrated the instrument.',
  },
  {
    id: 'concise-due-to-the-fact',
    family: 'concise',
    tier: 'out-of-scope',
    source: 'Due to the fact that the sample was small, the results are tentative.',
    target: 'Because the sample was small, the results are tentative.',
  },
  {
    id: 'pun-oxford',
    family: 'punctuation',
    tier: 'auto',
    source: 'The study examined sleep, memory and attention.',
    target: 'The study examined sleep, memory, and attention.',
  },
  {
    id: 'pun-space-before',
    family: 'punctuation',
    tier: 'auto',
    source: 'The samples were prepared , and the results were recorded .',
    target: 'The samples were prepared, and the results were recorded.',
  },
  {
    id: 'pun-two-item-list',
    family: 'punctuation',
    tier: 'nochange',
    source: 'The report covered the budget and the schedule.',
    target: 'The report covered the budget and the schedule.',
    note: 'No serial comma for two items.',
  },
  {
    id: 'double-negative',
    family: 'usage',
    tier: 'auto',
    source: 'He could not hardly finish the work.',
    target: 'He could hardly finish the work.',
  },
  {
    id: 'modal-able',
    family: 'usage',
    tier: 'auto',
    source: 'They can able to finish the task.',
    target: 'They can finish the task.',
  },

  // -------------------------------------------------------------------------
  // 7. Protected spans
  // -------------------------------------------------------------------------
  {
    id: 'protect-quote',
    family: 'protected-span',
    tier: 'nochange',
    source: 'The author wrote, "The results is always bad, and the committee have their reasons."',
    target: 'The author wrote, "The results is always bad, and the committee have their reasons."',
  },
  {
    id: 'protect-url',
    family: 'protected-span',
    tier: 'nochange',
    source: 'The source (see https://example.com/a_b?x=1) was cited.',
    target: 'The source (see https://example.com/a_b?x=1) was cited.',
  },
  {
    id: 'protect-footnote',
    family: 'protected-span',
    tier: 'nochange',
    source: 'The finding[^1] was replicated.',
    target: 'The finding[^1] was replicated.',
  },
  {
    id: 'protect-code',
    family: 'protected-span',
    tier: 'nochange',
    source: 'The code `p < 0.05` was reported.',
    target: 'The code `p < 0.05` was reported.',
  },
  {
    id: 'protect-em-dash',
    family: 'protected-span',
    tier: 'nochange',
    source: 'The team\u2019s analysis\u2014though preliminary\u2014was sound.',
    target: 'The team\u2019s analysis\u2014though preliminary\u2014was sound.',
  },

  // -------------------------------------------------------------------------
  // 8. Precision traps (must not over-correct)
  // -------------------------------------------------------------------------
  {
    id: 'trap-human-collective',
    family: 'dialect',
    tier: 'suggest',
    source: 'The team have their own views.',
    target: 'The team have their own views.',
    note: 'Human collective: British agreement is defensible; suggest only.',
  },
  {
    id: 'trap-number-plural',
    family: 'dialect',
    tier: 'nochange',
    source: 'A number of participants have completed the survey.',
    target: 'A number of participants have completed the survey.',
  },
  {
    id: 'trap-who-i-consulted',
    family: 'dialect',
    tier: 'nochange',
    source: 'The participants who I consulted agreed.',
    target: 'The participants who I consulted agreed.',
  },
  {
    id: 'trap-tense-narrative',
    family: 'dialect',
    tier: 'nochange',
    source: 'The samples were prepared, and the results were recorded.',
    target: 'The samples were prepared, and the results were recorded.',
    note: 'Clause coordination must not be read as noun coordination.',
  },
  {
    id: 'trap-coordination-effect-size',
    family: 'dialect',
    tier: 'nochange',
    source: 'The replication sample was small, and the effect size was modest.',
    target: 'The replication sample was small, and the effect size was modest.',
  },
  {
    id: 'trap-coordination-depends',
    family: 'dialect',
    tier: 'nochange',
    source: 'The new method is better, and the outcome depends on the sample.',
    target: 'The new method is better, and the outcome depends on the sample.',
  },
];

export interface MotherParagraph {
  id: string;
  source: string;
  target: string;
}

const PARAGRAPH_FAMILIES: Array<{ id: string; families: string[] }> = [
  { id: 'p1-agreement', families: ['agreement'] },
  { id: 'p2-verbs', families: ['verb-form', 'mandative'] },
  { id: 'p3-nouns', families: ['article', 'quantifier', 'comparative'] },
  { id: 'p4-prepositions', families: ['preposition', 'collocation'] },
  { id: 'p5-syntax', families: ['syntax'] },
  { id: 'p6-style', families: ['spelling', 'possessive', 'concise', 'punctuation', 'usage'] },
  { id: 'p7-protected', families: ['protected-span'] },
  { id: 'p8-traps', families: ['dialect'] },
];

/** Build the full passage by joining every case of a family block. */
export function buildParagraph(families: string[], id = families.join('+')): MotherParagraph {
  const cases = MOTHER_CASES.filter((c) => families.includes(c.family));
  return {
    id,
    source: cases.map((c) => c.source).join(' '),
    target: cases.map((c) => c.target).join(' '),
  };
}

/** One paragraph per rule-family block, in reading order. */
export const MOTHER_PARAGRAPHS: MotherParagraph[] = PARAGRAPH_FAMILIES.map((p) =>
  buildParagraph(p.families, p.id)
);

/** The complete passage, both directions. */
export const MOTHER_FULL = buildParagraph(
  [...new Set(MOTHER_CASES.map((c) => c.family))],
  'mother-full'
);


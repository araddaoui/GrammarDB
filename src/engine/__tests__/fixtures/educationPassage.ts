/**
 * Education passage supplied by the user on 2026-12-31.
 *
 * The supplied "output" corrected 23 sites but retained four grammatical
 * errors: "difficult concentrating", "should receiving", "institutions
 * adopts", and "approaches which encourages". The reviewed target below
 * fixes all 27 sites and pins the complete edit attribution.
 */

import { PassageEdit } from './passageHardening';

export const EDUCATION_INPUT = `Education have always played an important role in the development of societies. However, the way people acquires knowledge has changed significantly over the last decades. In the past, students was mainly dependent on teachers and textbooks, whereas today they can access informations from thousands of online sources.

Many educators believes that technology have transformed the learning process in ways that was unimaginable before. Although digital platforms offers numerous advantages, it also creates challenges that should not be ignored. For example, students who spends too much time in front of screens often finds it difficult concentrating on complex academic tasks.

One of the main problems facing modern education are the unequal access to technological resources. Students living in rural areas frequently has fewer opportunities than those who lives in major cities. This situation make it difficult for educational institutions to provide an equal learning experience to everyone.

If governments invested more money in education, many of these problems will be solved. However, some policymakers argues that educational reforms requires more than simply increasing the financial resources. They suggest that teachers should receiving better training and that schools must be provided with the necessary infrastructures.

Another important issue concern the relationship between teachers and students. Some teachers continues using methods that were developed several decades ago, without considering how the needs of learners has evolved. It is therefore essential that educational institutions adopts approaches which encourages critical thinking and independent learning.

Despite of these challenges, I strongly believe that education can contributes to building a more equitable society, provided that all students are given the opportunities they deserves.`;

export const EDUCATION_EXPECTED = `Education has always played an important role in the development of societies. However, the way people acquire knowledge has changed significantly over the last decades. In the past, students were mainly dependent on teachers and textbooks, whereas today they can access information from thousands of online sources.

Many educators believe that technology has transformed the learning process in ways that were unimaginable before. Although digital platforms offer numerous advantages, it also creates challenges that should not be ignored. For example, students who spend too much time in front of screens often find it difficult to concentrate on complex academic tasks.

One of the main problems facing modern education is the unequal access to technological resources. Students living in rural areas frequently have fewer opportunities than those who live in major cities. This situation makes it difficult for educational institutions to provide an equal learning experience to everyone.

If governments invested more money in education, many of these problems would be solved. However, some policymakers argue that educational reforms require more than simply increasing the financial resources. They suggest that teachers should receive better training and that schools must be provided with the necessary infrastructures.

Another important issue concerns the relationship between teachers and students. Some teachers continue using methods that were developed several decades ago, without considering how the needs of learners have evolved. It is therefore essential that educational institutions adopt approaches which encourage critical thinking and independent learning.

Despite these challenges, I strongly believe that education can contribute to building a more equitable society, provided that all students are given the opportunities they deserve.`;

export const EDUCATION_EDITS: PassageEdit[] = [
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'have', replacement: 'has' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'acquires', replacement: 'acquire' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'was', replacement: 'were' },
  { ruleId: 'BC-MASS-PLURAL-001', original: 'informations', replacement: 'information' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'believes', replacement: 'believe' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'have', replacement: 'has' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'was', replacement: 'were' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'offers', replacement: 'offer' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'spends', replacement: 'spend' },
  {
    ruleId: 'VAL-TO-INF-GERUND-001',
    original: 'find it difficult concentrating',
    replacement: 'find it difficult to concentrate',
  },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'finds', replacement: 'find' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'are', replacement: 'is' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'has', replacement: 'have' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'lives', replacement: 'live' },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'make', replacement: 'makes' },
  { ruleId: 'COND-2ND-APODOSIS-001', original: 'will be', replacement: 'would be' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'argues', replacement: 'argue' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'requires', replacement: 'require' },
  {
    ruleId: 'TNS-AUX-BASE-001',
    original: 'should receiving',
    replacement: 'should receive',
  },
  { ruleId: 'BC-SVA-SINGULAR-001', original: 'concern', replacement: 'concerns' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'continues', replacement: 'continue' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'has', replacement: 'have' },
  { ruleId: 'SUBJ-MAND-VERB-001', original: 'adopts', replacement: 'adopt' },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'encourages', replacement: 'encourage' },
  { ruleId: 'PREP-DESPITE-OF-001', original: 'Despite of', replacement: 'Despite' },
  {
    ruleId: 'TNS-AUX-BASE-001',
    original: 'can contributes',
    replacement: 'can contribute',
  },
  { ruleId: 'BC-SVA-PLURAL-001', original: 'deserves', replacement: 'deserve' },
];

export const EDUCATION_CONTROLS = [
  'Education has always played an important role in the development of societies.',
  'For example, students who spend too much time in front of screens often find it difficult to concentrate on complex academic tasks.',
  'They suggest that teachers should receive better training and that schools must be provided with the necessary infrastructures.',
  'They suggest that teachers should be receiving better training.',
  'It is therefore essential that educational institutions adopt approaches which encourage critical thinking and independent learning.',
  'Students living in rural areas frequently have fewer opportunities than those who live in major cities.',
];

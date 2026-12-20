/**
 * Fifty-sentence adversarial passage used to catch harmful edits.
 *
 * The passage is intentionally dense with errors across many rule families.
 * It has two coupled requirements: every intended correction in the reviewed
 * expected text must be applied deterministically, and protected spans and
 * already-correct controls must survive untouched. A second application must
 * be a fixed point.
 */
export const ADVERSARIAL_PASSAGE = `Universities must to offer more support, and writing centres should to hire trained editors. Last year, a student would of failed the course if she had not asked for advices. The centre has became a place where researchers receive informations about publishing. She has wrote three papers, but she has never went to a conference. He don't speak much, and she don't never ask questions.

He can speaks three languages, and he did not went to a language school. This is an unique chance to attend an university abroad, and the application takes a hour. The students taught theirselves, and the professor trusted hisself to guide them. The outcome depends of the funding, and the committee is aware about the risks. Some editors are interested on grammar, but my approach is different of theirs.

Researchers have worked on this question since three years, and the debate began in 1990s. The team collected more evidences, and further researches followed. It is worth to mention that the team did not found any errors. The more bigger the sample is, the more easier the analysis becomes. If I was you, I would of asked for help. He is the most biggest critic of the plan, and he is more better informed than anyone.

The results were less accurate then expected, so the team discussed about the problem. Despite of the delay, the report was finished in Monday. She apologised, but another students did not accept it, and the others people left. Much students avoid to talk about their mistakes, and most of people enjoy to read comments. I look forward to meet you, and I am agree with your proposal. The manager made me to rewrite the report, and she let him to leave early.

Between you and I, the childrens books were on the teacher desk. The paper was wrote by two authors, and the accident was happened in 2019. He said me that the data was ready, and she explained me the method. Three year ago, five student joined the project. This results suggest that these book are useful. One of the reason is clear, and each students received feedback. The people is waiting outside, and the police is looking for him.

The results of the study shows a clear pattern, and the number of participants have increased. Neither the students nor the supervisor were aware of the problem. A number of researchers has criticised the method, and each of the authors were invited. There is several reasons for this, and there is also many exceptions. Everyone have the right to speak, and nobody are allowed to interrupt.

The book who I borrowed is old, and the man which called me is my uncle. Whom do you think wrote the report? Yesterday I go to the library, and last week she come late. I am living here since 2015, and she is working in this lab since March. Last year I have visited Tunis, and two days ago he has sent the file.

If I would have more time, I would write a longer paper, and if he will come tomorrow, we will begin. Why you rejected the paper? She asked where was the library, and he wondered why did the experiment fail. My brother he is a doctor, and the book which I read it was long. He is teacher, and she works as engineer in a bank. He sings very good, and she runs quick.

He speaks fluently English, and always I drink tea. Although the plan was costly, but the board approved it. Because it rained, so we stayed home. It is need to be revised, and the equipment is broke. She not coming today, and they been working since morning. Its been a long year, and their going to publish soon.

Me and my friend went to the lab, and him and I wrote the report. My sister has thirty years, and my brother have two children. He suggested to go home, and she recommended me to read the book. I am used to work at night, and she is looking forward to see the results. The study was long, it took three years. The aim of this paper is to discussing the problem. There is a few water in the tank.

Write papers in English are difficult for many students. It was so a good paper, and he is not enough qualified. Despite he was tired, he continued, and because of the team was late, we started.

Walking through the corridor, the lecture began without me. The experiment was finished, and the results were analysed carefully. The participants were asked to read the text, to answer the questions, and then they should write a summary. He is not only a skilled linguist but also teaches with great enthusiasm. The team collected new data. Which surprised everyone. She bought book yesterday, and he gave presentation without notes. The knowledge is power, and the life is often hard.

Is important to note that costs rose, and exist many reasons for this. The team entered the lab, checks the equipment, and then started the test. Rarely he explains the method, and never he asks questions. The summary of the many interviews, which the researcher collected over several years in three countries, are included in the appendix. If the board had approved the plan, we will have finished by now.

She said, "These results does not supports the theory." The behaviour of the group had had a lasting effect, and I know that that approach works. Between you and me, if I were you, I would ask for help. Whom did you invite, and who invited you? I have five years of experience, and my sisters-in-law's house is near the river. The committee have not yet reached their decision, and the data was collected in 2020.

Each of the participants was interviewed, and neither of them was nervous. She plays the piano, and she is the best player in the school. The staff are friendly, and the news is good. It is very, very important to read the full report, and the organisation analysed the data at the centre. See https://example.org/paper and doi:10.1000/xyz123 for details. [[1]](#_ftn1)

[[1]](#_ftnref1) Johnson, M. (2023). Writing in a Second Language. Journal of Applied Linguistics.`;


/**
 * Deterministic auto-apply output for the fifty-sentence passage. Every
 * sentence here was reviewed by hand; the test pins this exact text so any
 * regression that changes corrected prose or re-corrupts a control is caught.
 */
export const ADVERSARIAL_PASSAGE_EXPECTED = `Universities must offer more support, and writing centres should hire trained editors. Last year, a student would have failed the course if she had not asked for advice. The centre has become a place where researchers receive information about publishing. She has written three papers, but she has never gone to a conference. He doesn't speak much, and she doesn't ever ask questions.

He can speak three languages, and he did not go to a language school. This is a unique chance to attend a university abroad, and the application takes an hour. The students taught themselves, and the professor trusted himself to guide them. The outcome depends on the funding, and the committee is aware of the risks. Some editors are interested in grammar, but my approach is different from theirs.

Researchers have worked on this question for three years, and the debate began in the 1990s. The team collected more evidence, and further research followed. It is worth mentioning that the team did not find any errors. The bigger the sample is, the easier the analysis becomes. If I were you, I would have asked for help. He is the biggest critic of the plan, and he is better informed than anyone.

The results were less accurate than expected, so the team discussed the problem. Despite the delay, the report was finished on Monday. She apologised, but other students did not accept it, and the other people left. Many students avoid talking about their mistakes, and most people enjoy reading comments. I look forward to meeting you, and I agree with your proposal. The manager made me rewrite the report, and she let him leave early.

Between you and me, the children's books were on the teacher's desk. The paper was written by two authors, and the accident happened in 2019. He told me that the data was ready, and she explained to me the method. Three years ago, five students joined the project. These results suggest that these books are useful. One of the reasons is clear, and each student received feedback. The people are waiting outside, and the police are looking for him.

The results of the study show a clear pattern, and the number of participants has increased. Neither the students nor the supervisor was aware of the problem. A number of researchers have criticised the method, and each of the authors was invited. There are several reasons for this, and there are also many exceptions. Everyone has the right to speak, and nobody is allowed to interrupt.

The book that I borrowed is old, and the man who called me is my uncle. Who do you think wrote the report? Yesterday I went to the library, and last week she came late. I have been living here since 2015, and she has been working in this lab since March. Last year I visited Tunis, and two days ago he sent the file.

If I had more time, I would write a longer paper, and if he comes tomorrow, we will begin. Why did you reject the paper? She asked where the library was, and he wondered why the experiment failed. My brother is a doctor, and the book which I read was long. He is a teacher, and she works as an engineer in a bank. He sings very well, and she runs quickly.

He speaks English fluently, and I always drink tea. Although the plan was costly, the board approved it. Because it rained, we stayed home. It needs to be revised, and the equipment is broken. She is not coming today, and they have been working since morning. It's been a long year, and they're going to publish soon.

My friend and I went to the lab, and he and I wrote the report. My sister is thirty years old, and my brother has two children. He suggested going home, and she recommended that I read the book. I am used to working at night, and she is looking forward to seeing the results. The study was long; it took three years. The aim of this paper is to discuss the problem. There is a little water in the tank.

Writing papers in English is difficult for many students. It was such a good paper, and he is not qualified enough. Although he was tired, he continued, and because the team was late, we started.

When I walked through the corridor, the lecture began without me. The experiment was finished, and the results were analysed carefully. The participants were asked to read the text, to answer the questions, and then to write a summary. He is not only a skilled linguist but also teaches with great enthusiasm. The team collected new data, which surprised everyone. She bought a book yesterday, and he gave a presentation without notes. Knowledge is power, and life is often hard.

It is important to note that costs rose, and there are many reasons for this. The team entered the lab, checked the equipment, and then started the test. Rarely does he explain the method, and never does he ask questions. The summary of the many interviews, which the researcher collected over several years in three countries, is included in the appendix. If the board had approved the plan, we would have finished by now.

She said, "These results does not supports the theory." The behaviour of the group had had a lasting effect, and I know that that approach works. Between you and me, if I were you, I would ask for help. Whom did you invite, and who invited you? I have five years of experience, and my sisters-in-law's house is near the river. The committee has not yet reached its decision, and the data was collected in 2020.

Each of the participants was interviewed, and neither of them was nervous. She plays the piano, and she is the best player in the school. The staff are friendly, and the news is good. It is very, very important to read the full report, and the organisation analysed the data at the centre. See https://example.org/paper and doi:10.1000/xyz123 for details. [[1]](#_ftn1)

[[1]](#_ftnref1) Johnson, M. (2023). Writing in a Second Language. Journal of Applied Linguistics.`;

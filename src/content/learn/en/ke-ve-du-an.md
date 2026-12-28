---
title: Telling the story of your project
goal: Present the expense tracker in 60 to 90 seconds, then handle the questions that follow.
minutes: 25
---

"Tell me about a recent project." It comes up in nearly every interview, and many people answer: "My project uses Spring Boot, JPA, Flyway and Docker." That answer only tells the interviewer which technologies you used. They still do not know whom the project helps or what you decided while building it.

## A sample 80-second project introduction

Read this aloud; it takes about 80 seconds. The technical decision and the bug are examples; replace them with your own.

> I built an expense tracker, an API for recording what you spend and seeing how much goes to each category every month. I built all of it myself.
>
> Users log in, add expenses, filter by month and see totals. It is written in Java with Spring Boot and PostgreSQL, and it runs on a server with HTTPS.
>
> What I thought about most is who may see which expense. Anyone can change the id in a URL, so my query always filters by both the id and the logged-in user. I have a test where a second account tries to read someone else's data.
>
> The bug I remember best: opening the list sent 5 SQL queries. I turned on SQL logging and saw one extra query for each category. Now the first query fetches the categories too, and when I counted again there were 2.
>
> Failed logins are not limited yet. If I continue, that comes first.

It has five parts in this order: the problem, what the project does and where it runs, one technical decision, one bug you fixed, and what is still missing. The decision and the bug take more than half the time, 20 to 25 seconds each, because those two parts show the listener how you think. Technology gets one sentence.

Tell only one decision and one bug. This introduction helps the interviewer choose what to ask about in depth, so you do not have to cover everything.

Tell the bug in the order you worked on it: what you saw, where you looked, what the cause was, how you fixed it and how you checked the fix. The last part names something the project really lacks, together with what you would do about it.

If you worked alone, say "I" and not "we", or the listener cannot tell which part is yours. If you followed lessons or had help from AI, say so, then talk about the parts you decided yourself.

## Find bugs you fixed with git log

If you cannot remember a bug worth telling, look in your Git history. This command lists commits whose message contains "fix" or "sửa" (Vietnamese for "fix"):

```bash
git log --oneline -i --grep=fix --grep=sửa
```

Choose a bug whose cause you had to look for. A small bug with a clear account of how you found it is better than a big one told vaguely.

## Prepare for follow-up interview questions about your project

Interviewers usually ask about the things you have just said, so you can prepare. For the sample above, three questions are likely.

If you say that your query filters by the logged-in user, they may ask how the server knows who is calling. Be ready to explain the token: the server creates it at login, the client sends it with every request, and the server checks it to find out who the caller is. If you say that 5 SQL queries became 2, they may ask what the two do: one fetches the expenses on the current page, the other counts all the rows for pagination. If you say that the app runs on a server, they may ask what happens if that server fails. Describe how you back up the database and how you tested restoring from a backup.

## Your turn

1. Write the five parts with your own facts, three sentences each at most.
2. Put the paper away, start a timer, say it aloud and record it. Do not learn it word for word, because forgetting one sentence can make you stop. Remember the main idea of each part; the wording can differ every time.
3. Listen, and mark the sentences that someone new to the project would not understand.
4. Repeat until it takes 60 to 90 seconds.
5. Write down five questions people might ask next and practise answering them.

Then tell it to a friend. If they can say what the project is for, your explanation was clear.

## Check yourself

::::deep[After 20 seconds the interviewer interrupts with a question about JWT. What do you do?]
Answer it right away. They have chosen the part they want to ask about, so there is no need to go back and finish what you prepared.
::::

::::deep[Why bring up what is missing yourself?]
It shows that you know what your project lacks and what to do next.
::::

::::deep[Why does the problem come before the technology?]
Until people know what the project does, they cannot judge whether your choices fit. "I used PostgreSQL" only means something once they know what you need to store.
::::

## When an interviewer asks

:::interview[Does this project have real users?]{level=junior}
**If not, say so: I built it to learn, and right now I am the only user.**

Then say what you did as you would for a real product: HTTPS, tests, backups and a restore you tried. Add what you cannot know without users, such as how many people it can serve at once. Do not invent users: a follow-up such as "what time is it busiest?" would leave you without an answer.
:::

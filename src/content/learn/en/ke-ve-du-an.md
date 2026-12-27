---
title: Telling the story of your project
goal: Present the expense tracker in 60 to 90 seconds, then handle the questions that follow.
minutes: 25
skip: Inside the machine
---

"Tell me about a recent project." You are very likely to hear this one. Answer with a list of technologies and the listener knows what you installed, but not what you thought about.

## In plain words

Presenting a project means handing the listener a small map. They look at it and pick a place to dig.

Five parts, in this order:

| Part | Answers | About |
| --- | --- | --- |
| The problem | Who needs what? | 10 seconds |
| What it is | What can it do, built with what, running where? | 15 seconds |
| One decision | What did you choose, and why? | 20 seconds |
| One bug | What did you see, how did you find it, how did you fix it? | 25 seconds |
| What you would improve | What is still missing? | 10 seconds |

Tell **one** decision and **one** bug.

## Try it

This is an example. Replace the bug and the decision with your own.

> I built an expense tracker, an API for recording what you spend and seeing how much goes to each category every month. I built all of it myself.
>
> Users log in, add expenses, filter by month and see totals. It is written in Java with Spring Boot and PostgreSQL, and it runs on a server with HTTPS.
>
> What I thought about most is who may see which expense. Anyone can change the id in a URL, so my query always filters by both the id and the logged-in user. I have a test where a second account tries to read someone else's data.
>
> The bug I remember best: opening the list sent 8 SQL queries. I turned on SQL logging and saw one extra query for each category. Now the first query fetches the categories too, and when I counted again there were 2.
>
> Failed logins are not limited yet. If I continue, that comes first.

Notice three things:

- Technology takes up one sentence.
- The bug is told in order: what I saw, where I looked, the cause, how I checked the fix.
- The missing part is real, and you already have an idea for it.

### Find the bugs you fixed

This command finds commits that contain "fix" or "sửa" (Vietnamese for "fix"):

```bash
git log --oneline -i --grep=fix --grep=sửa
```

Choose a bug whose cause you had to **look for**. A small bug with a clear search beats a big one told vaguely.

### What they may ask next

| You just said | They may ask | Prepare |
| --- | --- | --- |
| Filter by the logged-in user | How does the server know who is calling? | The path of the token, from login onwards |
| From 8 queries to 2 | What are the two? | One fetches the page, one counts all the rows |
| It runs with HTTPS | What if the server dies? | Your backups, and the time you tested a restore |

## Common mistakes

**Reading out a list of technologies.** "My project uses Spring Boot, JPA, Flyway and Docker" does not say whom it helps.

**Saying "we" when you worked alone.** The listener cannot tell which part is yours. If you followed lessons or had help from AI, say so, then talk about the parts you decided yourself.

**Learning it word for word.** Forget one sentence and you freeze. Remember five parts with one idea each, and let the words change every time.

## Your turn

1. Write the five parts with your own facts, three sentences each at most.
2. Put the paper away, start a timer and say it aloud. Record it.
3. Listen. Mark the sentences that someone new to the project would not understand.
4. Repeat until it takes 60 to 90 seconds.
5. Write down five questions people might ask next and practise answering each.

You are done when you can do it three times in a row without notes, and a friend who listened can say what the project is for.

## Check yourself

::::deep[After 20 seconds the interviewer interrupts with a question about JWT. What do you do?]
Answer it right away. They have found the part they want to hear, so there is no need to go back and finish your speech.
::::

::::deep[Why bring up what is missing yourself?]
It shows that you can see the limits of your own work.
::::

::::deep[Why does the problem come before the technology?]
Until people know what the project does, they cannot judge whether your choices fit. "I used PostgreSQL" only means something once they know what you need to store.
::::

## When an interviewer asks

:::interview[Does this project have real users?]{level=junior}
**If not, say so: I built it to learn, and right now I am the only user.**

Then say what you did to make it realistic: HTTPS, tests, backups and a restore you tried. Add what you cannot know without users, such as how many people it can serve at once. If you invent users, the next question will be "what time is it busiest?".
:::

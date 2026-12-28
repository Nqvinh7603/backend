---
title: Telling the story of your project
goal: Present the expense tracker in 60 to 90 seconds, then handle the questions that follow.
minutes: 25
---

"Tell me about a recent project." It comes up in nearly every interview, and many people answer: "My project uses Spring Boot, JPA, Flyway and Docker." Now the listener knows what you installed. Whom it helps and what you were thinking while you built it, they still do not know.

## Hear it once

Read this aloud; it takes about 80 seconds. The decision and the bug are examples, to be replaced with your own.

> I built an expense tracker, an API for recording what you spend and seeing how much goes to each category every month. I built all of it myself.
>
> Users log in, add expenses, filter by month and see totals. It is written in Java with Spring Boot and PostgreSQL, and it runs on a server with HTTPS.
>
> What I thought about most is who may see which expense. Anyone can change the id in a URL, so my query always filters by both the id and the logged-in user. I have a test where a second account tries to read someone else's data.
>
> The bug I remember best: opening the list sent 5 SQL queries. I turned on SQL logging and saw one extra query for each category. Now the first query fetches the categories too, and when I counted again there were 2.
>
> Failed logins are not limited yet. If I continue, that comes first.

Five parts follow one another: the problem, what it is and where it runs, one decision, one bug, and what is still missing. The decision and the bug take more than half the time, 20 to 25 seconds each, because that is where the listener sees you think. Technology gets one sentence.

Tell only one of each. You are handing over a small map so they can pick a place to dig, and you do not have to walk them through all of it.

The bug is told in the order it happened to you: what you saw, where you looked, what the cause was, how you checked the fix. The last line names a real gap, together with what you would do about it.

If you worked alone, say "I" and not "we", or the listener cannot tell which part is yours. If you followed lessons or had help from AI, say so, then talk about the parts you decided yourself.

## Find the bugs you fixed

Sit and try to remember, and usually no bug worth telling comes to mind. Git remembers for you. This command finds commits that contain "fix" or "sửa" (Vietnamese for "fix"):

```bash
git log --oneline -i --grep=fix --grep=sửa
```

Choose a bug whose cause you had to look for. A small bug with a clear search beats a big one told vaguely.

## What they ask next

Each thing you say invites a question, so you can see it coming. Say "filter by the logged-in user" and you will hear "how does the server know who is calling?", so prepare the path of the token from login onwards. Say "from 5 queries to 2" and they ask what the two are: one fetches the page, one counts all the rows. Say "it runs on a server" and they ask what happens if that server dies, so talk about your backups and the time you tested a restore.

## Your turn

1. Write the five parts with your own facts, three sentences each at most.
2. Put the paper away, start a timer, say it aloud and record it. Do not learn it word for word, or one forgotten sentence will freeze you. Remember one idea per part and let the words change every time.
3. Listen, and mark the sentences that someone new to the project would not understand.
4. Repeat until it takes 60 to 90 seconds.
5. Write down five questions people might ask next and practise answering them.

Then tell it to a friend. If they can say what the project is for, you have told it well.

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

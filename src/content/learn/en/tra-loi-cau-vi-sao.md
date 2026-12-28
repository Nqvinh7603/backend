---
title: Answering "why"
goal: Explain every choice in your project, and stay calm when you do not know.
minutes: 25
---

"Why PostgreSQL?"

"Because the lesson used it."

That is honest, and sometimes it is exactly what happened. But if you stop there, the interviewer cannot tell whether you understand the technology you are using.

## Explain the trade-off behind choosing PostgreSQL

A "why" question asks about a trade-off: what you gain and what you give up by choosing this. The answer above only needs to go on and say so:

> At first I used it because the lesson did. But several people write to my project at once, and an interrupted write must not damage the data. My first version saved to a CSV file. I moved to PostgreSQL because it has transactions, foreign keys and `CHECK` to keep bad data out, and indexes for fast searches. The price is one more program to run, back up and upgrade. For one user on one machine, a file is enough.

This answer has four steps: what the project needs, the options, why this one, and what it costs. The last is the one people forget most. Without it the answer lists only advantages and sounds like an advert.

Do not criticise the other option. Files are still right in some cases, and if you can say when you would choose one, people believe you more. And do not say "because it is popular" or "because it is fast" when you have not measured it.

## Explain why you use DTOs, JWT and Flyway

The next three questions are about the expense tracker. First: why write DTOs (classes that hold only the data sent and received through the API) instead of returning the entity (the class that maps to a table)?

> The API should accept and return only what I allow. If I return the entity, every new column becomes a public field, maybe even the password hash. If I accept the entity, callers can set the owner of an expense themselves. In return, I have to write extra classes and code that copies data between the two.

Why JWT and not sessions?

> With sessions, the server keeps a list of who is logged in. With JWT, the information is in the token and the server only checks the signature. I chose JWT because different kinds of programs call the API and the server has nothing to store. The weak spot is that a token is hard to revoke before it expires, so I keep the lifetime short. With one website and one server, sessions would be a good choice too.

Why Flyway?

> The tables on my machine, in the tests and on the server must be the same. If I type the SQL by hand on each machine, sooner or later I will forget one. If Hibernate updates the tables, it cannot know that I renamed a column; it just adds a new one. Flyway runs numbered SQL files in order, each one once. The drawback is that I can no longer edit a file that has run. If I made a mistake, I have to add another file to correct it.

## Explain why money is not stored as double

Some choices can be proved with a few lines of code, run during the interview. Suppose they ask why you do not store money as `double`:

```java run
public class Main {
    public static void main(String[] args) {
        double total = 0;
        for (int i = 0; i < 10; i++) {
            total = total + 0.1;
        }
        System.out.println(total);
        System.out.println(total == 1.0);
    }
}
```

```output
0.9999999999999999
false
```

> Money has to be exact, and `double` can only hold something close to 0.1. The đồng has no smaller unit, so I use `long`, a whole-number type, and sums are always exact. For dollars or interest rates I would use `BigDecimal`, and then I have to choose how to round.

## Answer when you do not know an interview question

Some interviewers ask deeper and deeper until you can no longer answer, to see how you handle it. Guessing is the worst thing you can do. Say what you are sure of, say plainly what you do not know, then say how you would find out.

## Your turn

1. List five things you chose in the project, such as Docker, pagination or Testcontainers.
2. Write the four steps for each, one sentence per step. If one has no "what it costs", it is not finished.
3. Ask someone to say nothing but "why?" three times in a row after each of your answers.

## Check yourself

::::deep[The interviewer says: "For a project this small, a file would do, wouldn't it?" What do you answer?]
Agree with the part that is true: for you alone, a file is enough. Then say when a file stops being enough: once several people write, you have to handle locking, searching and interrupted writes yourself, which means rebuilding part of a database.
::::

::::deep[Why does "what it costs" make your answer more believable?]
Anyone can copy a list of advantages. To know the drawbacks, you have to have used the thing or thought hard about it.
::::

::::deep[You realise that one of your old choices was poor. Should you defend it?]
No need. Say what you based it on then, what you know now, and how you would change it.
::::

## When an interviewer asks

:::interview[Why didn't you use MongoDB? (and you have never used it)]{level=junior}
**"I haven't used MongoDB, so I can't give you a fair comparison. I chose PostgreSQL because my data has clear relationships."**

An expense belongs to a category and a user, I need totals by category, and I want foreign keys to keep the data right. If I really had to choose, I would write down the most common queries, try them in both, and compare.
:::

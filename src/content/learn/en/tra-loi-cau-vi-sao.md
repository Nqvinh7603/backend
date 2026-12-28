---
title: Answering "why"
goal: Explain every choice in your project, and stay calm when you do not know.
minutes: 25
skip: Inside the machine
---

"Why PostgreSQL?" Sometimes the honest answer is "because the lesson used it". Stop there, and nobody can tell whether you understand what you are using.

## In plain words

A "why" question asks about a **trade-off**: what you gain and what you give up by choosing this. You do the same when you choose between a motorbike and the bus.

Four steps, one or two sentences each:

1. **The need**: a concrete task in the project.
2. **The options**: at least two.
3. **Why this one**: it fits the need from step 1.
4. **What it costs**: every option has a price. Without this step you sound like an advert.

Starting with "at first I used it because the lesson did" is fine, as long as all four steps follow.

## Try it

**Why PostgreSQL and not a file?**

| Step | Answer |
| --- | --- |
| The need | Many people write at once, filter by month, and an interrupted write must not damage the data |
| The options | A CSV file, like my first version, or a database |
| Why this one | It has transactions, foreign keys and `CHECK` to keep bad data out, and indexes for fast searches |
| What it costs | One more program to run, back up and upgrade. For one user on one machine, a file is enough |

The four answers below follow the same steps, written the way you would say them.

### Why DTOs instead of returning the entity?

"The API should accept and return only what I allow. If I return the entity, every new column becomes a public field, maybe even the password hash. If I accept the entity, callers can set the owner of an expense themselves. The price is extra classes and code that copies data back and forth."

### Why JWT and not sessions?

"The server has to know who is calling on every request. With sessions, the server keeps a list of who is logged in. With JWT, the information is in the token and the server only checks the signature. I chose JWT because different kinds of programs call the API and the server has nothing to store. The price is that a token is hard to take back before it expires, so I keep the lifetime short. With one website and one server, sessions would be a good choice too."

### Why Flyway?

"The tables on my machine, in the tests and on the server must be the same. Doing it by hand, sooner or later I will forget one place. If Hibernate updates the tables, it cannot know that I renamed a column; it just adds a new one. Flyway runs numbered SQL files in order, each one once, and the files live in Git. The price is that I can no longer edit a file that has run. If I made a mistake, I write the next file."

### Why not store money as double?

This one comes with evidence you can run:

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

"Money has to be exact, and `double` can only hold something close to 0.1. The đồng has no smaller unit, so I use `long`: compact, and sums are always exact. For dollars or interest rates I would use `BigDecimal`, and then I have to choose how to round."

## Common mistakes

**"Because it is popular" or "because it is fast".** If you have not measured it, do not say fast.

**Running down the other option.** Files, sessions and `double` all have their place. Be able to say when you would choose them.

**Guessing when you do not know.** Some interviewers keep asking until you run out of answers, to see what you do there. A good reply has three parts:

1. What I am sure of.
2. What I do not know, said plainly.
3. How I would find out.

## Your turn

1. List five things you chose in the project, such as Docker, pagination or Testcontainers.
2. Write the four steps for each, one sentence per step.
3. Ask someone to say nothing but "why?" three times in a row after each of your answers.

You are done when all five have a "what it costs".

## Check yourself

::::deep[The interviewer says: "For a project this small, a file would do, wouldn't it?" What do you answer?]
Agree with the part that is true: for you alone, a file is enough. Then name the limit: once several people write, you have to handle locking, searching and interrupted writes yourself, which means rebuilding part of a database.
::::

::::deep[Why does "what it costs" make your answer more believable?]
Anyone can copy a list of advantages. To know the price, you have to use the thing or think hard about it.
::::

::::deep[You realise that one of your old choices was poor. Should you defend it?]
No need. Say what you based it on then, what you know now, and how you would change it.
::::

## When an interviewer asks

:::interview[Why didn't you use MongoDB? (and you have never used it)]{level=junior}
**"I haven't used MongoDB, so I can't give you a fair comparison. I chose PostgreSQL because my data has clear relationships."**

An expense belongs to a category and a user, I need totals by category, and I want foreign keys to keep the data right. If I really had to choose, I would write down the most common queries, try them in both, and compare.
:::

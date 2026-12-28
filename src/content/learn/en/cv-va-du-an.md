---
title: Your CV and your project
goal: Write a one-page CV where you can explain every line, with a repo that makes sense as soon as it opens.
minutes: 25
skip: Inside the machine
---

You have an API running on a real server. The person hiring does not know that yet. All they have is a sheet of paper and a link, so those two have to speak for you.

## In plain words

A **CV** is one page that answers one question: is it worth inviting this person to talk? It does not have to tell your whole story.

Every line on a CV is an invitation to ask. Write "JWT" and you are inviting questions about JWT. So there is only one rule to remember: **write what you really did and can explain for two minutes**.

Without work experience, your project is the main evidence, so put it near the top:

1. Name, the job you want, email, phone, GitHub link.
2. The project.
3. Skills: only what you used in the project.
4. Education, then any jobs you have had, including ones that have nothing to do with code.

## Try it

Here is an example of the project section. The name, the links and every number must be replaced with yours.

```text
Expense tracker: an API to record expenses and see monthly totals by category
Personal project, October to December 2026
Live: https://...      Code: https://github.com/...

- Built alone, from table design to deployment: Java 25, Spring Boot 4.2, PostgreSQL.
- JWT login. Users see only their own expenses; a test tries it with a second account.
- 16 tests, 9 of them against a real PostgreSQL. GitHub Actions runs all of them on every pull request.
- Expense list: from 5 SQL queries down to 2 after fixing an N+1 problem.
- Nightly database backups, restored once into an empty database to prove they work.
```

It says what the thing is, where to see it, which part you did and what you measured. The numbers come from the project itself. Maven prints the number of tests on the `Tests run` line. Count SQL queries in the log. If you cannot open it and show someone, leave the number out.

| Weak line | Why it is weak | Better |
| --- | --- | --- |
| Proficient in Java, Spring, Docker, Kafka | No evidence, and you never used Kafka | Name Java, Spring Boot and Docker in the project that used them. Drop Kafka |
| Java 90%, SQL 80% | Nobody knows what 100% is | Remove skill bars altogether |
| Highly secure system | Cannot be checked | Users see only their own expenses, with a test |
| Took part in developing an app | Unclear what you did | Built alone, from table design to deployment |

### The first minute in your repo

A GitHub repo page shows, from top to bottom: the name and short description, the file list with the latest commit and its CI mark, then the README. A reader in a hurry sees only that.

So the README should have, in this order:

1. One sentence on what it does, and the live link.
2. The commands to run it on another machine: `docker compose up -d --wait` starts the database, set `JWT_SECRET`, then `./mvnw spring-boot:run`.
3. A few `curl` commands with their output: log in, add an expense, see the monthly total.
4. A few decisions and the reasons, such as "amounts are stored as whole đồng".
5. What is not done yet.

## Common mistakes

**A password in the repo.** Deleting the file in a new commit leaves it in the old ones. Treat the password as leaked: change it first, then clean the repo.

**A dead link.** The server expires in the very week you apply. Before you send anything, open every link in a private window. You are not logged in there, just like your reader.

**Code you cannot explain.** If AI wrote a part you do not understand yet, learn it or take it out.

**Exaggerating.** One more question is enough to expose it, and then the true lines are doubted as well.

## Your turn

1. Write your project section in the shape above, six lines at most.
2. Run the tests again and recount every number.
3. Write the README with the five parts. Clone the repo into a new folder and follow your own README. First run `docker compose down` in the old folder, to free port 5432.
4. Export the CV as a PDF, exactly one page.
5. Give it to someone who does not code. After one minute, ask: "What does this project do?"

You are done when that person answers correctly, the fresh clone runs, and you can talk for two minutes about each line.

## Check yourself

::::deep[A job ad mentions Kafka, and you have only read one article about it. Do you list Kafka as a skill?]
No, that section is for things you have used. If asked, tell the truth: you have read about it, you know what problem it solves, you have not used it in a project.
::::

::::deep[Why does a README need both a live link and the commands to run it?]
The link is for people who want a quick look, the commands for people who want to read and run the code. If the server happens to be down that day, the second way still works.
::::

::::deep[Why does "16 tests" not say much on its own?]
You can have many tests that check nothing important. Say what they protect, such as "one user cannot read another user's expenses", and the number starts to mean something.
::::

## When an interviewer asks

:::interview[Your CV says some tests use a real PostgreSQL. Can you tell me more?]{level=junior}
**When the tests run, Testcontainers starts a real PostgreSQL in Docker, Flyway creates the tables, and the tests write and read through it.**

I did that because a stand-in database can accept SQL that PostgreSQL rejects. The price is that these tests are slower, so I keep the calculation rules in unit tests. Have an answer of about this size ready for every line of your CV.
:::

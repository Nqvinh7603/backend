---
title: Your CV and your project
goal: Write a one-page CV where you can explain every line, with a repo that makes sense as soon as it opens.
minutes: 25
---

The person hiring reads your CV along with many others. Your API runs on a real server, with tests and a login, and they know nothing about any of it. All they have is a one-page CV and a link to your repo, the place on GitHub that holds the project's code.

## How to write a CV and project section without work experience

A CV helps an employer decide whether to invite you to an interview. In the interview, they base their questions on that same page. If you write "JWT", they will ask about JWT. So write only what you really did and can explain for two minutes.

Without work experience, your project is the main evidence, so put it near the top. Arrange the page like this:

1. Name, the job you want, email, phone, GitHub link.
2. The project.
3. Skills: only what you used in the project.
4. Education, then any jobs you have had, including ones that have nothing to do with code.

The project section can look like this. The name, the links and every number must be replaced with yours:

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

A reader knows at once what it is, where to see it, which part you did and what you measured. The N+1 problem mentioned above means loading a list, then running one more SQL query for each row in it. Every number can be checked: Maven prints the number of tests on its `Tests run` line, and the SQL queries can be counted in the log. If you cannot prove a number, leave it out.

Compare that with "Proficient in Java, Spring, Docker, Kafka". It comes with no evidence, and if you never used Kafka, one more question is enough for the interviewer to notice, and then they doubt the true lines as well. "Java 90%" should go too, since nobody knows what 100% is. And turn "Highly secure system" into something that can be checked: users see only their own expenses, with a test.

## How to write the README of your GitHub project

Behind the GitHub link, a reader sees the name and short description, the file list with the latest commit and its CI mark (which shows whether the last automatic test run passed), then the README, the file that introduces the project. Somebody short of time reads no further. Let the README answer in the order they would ask:

1. What it does, and the live link.
2. The commands to run it on another machine: `docker compose up -d --wait` starts the database, set `JWT_SECRET`, then `./mvnw spring-boot:run`.
3. A few `curl` commands with their output: log in, add an expense, see the monthly total.
4. A few decisions and the reasons, such as "amounts are stored as whole đồng".
5. What is not done yet.

## How to check links, passwords and code before you apply

Open every link in a private browser window. You are not logged in there, so you see what your reader sees. Also check when your server rental ends, so that the link still works while you are applying.

Look for passwords in the repo. Deleting the file in a new commit leaves it in the old ones, so if you find one, change the password first, then remove it from the repo.

Finally, reread your code. If AI wrote a part you cannot explain yet, learn it or take it out.

## Your turn

1. Write your project section in the shape above, six lines at most.
2. Run the tests again and recount every number.
3. Write the README with the five parts. Clone the repo (download a full copy) into a new folder and follow your own README. First run `docker compose down` in the old folder, so that the old database no longer occupies port 5432.
4. Export the CV as a PDF, exactly one page.
5. Give it to someone who does not code. After one minute, ask: "What does this project do?"

You are done when that person answers correctly and the fresh clone runs.

## Check yourself

::::deep[A job ad mentions Kafka, and you have only read one article about it. Do you list Kafka as a skill?]
No, that section is for things you have used. If asked, tell the truth: you have read about it, you know what problem it solves, you have not used it in a project.
::::

::::deep[Why does a README need both a live link and the commands to run it?]
The link is for people who want a quick look, the commands for people who want to read and run the code. If the server happens to be down that day, readers can still run the project themselves.
::::

::::deep[Why does "16 tests" not say much on its own?]
You can have many tests that check nothing important. Say what they check, such as "one user cannot read another user's expenses", and the number starts to mean something.
::::

## When an interviewer asks

:::interview[Your CV says some tests use a real PostgreSQL. Can you tell me more?]{level=junior}
**When the tests run, Testcontainers starts a real PostgreSQL in Docker, Flyway creates the tables, and the tests write and read through it.**

I did that because a stand-in database can accept SQL that PostgreSQL rejects. The price is that these tests are slower, so I keep the calculation rules in unit tests. Have an answer of about this size ready for every line of your CV.
:::

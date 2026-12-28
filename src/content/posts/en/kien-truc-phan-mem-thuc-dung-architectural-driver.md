---
title: "Pragmatic software architecture: architectural drivers, the architect's role and context-driven decisions"
description: "Four people, two months, under 10 requests a second, and someone wants six microservices on Kubernetes. How to ask for the numbers that decide an architecture, and build a simple version you can still split later."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [software-architecture, architectural-drivers, quality-attributes, pragmatism, architect-role]
---

:::summary
An architecture should come from what forces it: the work to be done, the deadline and budget, the mandated technology, and how good it has to be, in numbers. Tighten one and another has to give. Leave out any part that nothing forces, but keep the module boundaries strict so you can still split later.
:::

::::sheet
### The four driver groups
Architecture is chosen by **architectural drivers**: the things that force it into this shape rather than another. The most forgotten group is **quality attributes**.

- **Functional**: what the system must do
- **Business constraints**: deadline, people, money, law (GDPR)
- **Technical constraints**: existing platform, mandated language
- **Quality attributes**: how well, e.g. 99.5% availability

### Drivers pull on each other
Drivers are **connected**: pull one and you must give on another. An MVP one month earlier with the same people means cutting features.

```mermaid
flowchart TD
  F["Feature scope"] --- T["Deadline"]
  T --- Q["Quality attributes"]
  Q --- R["Infrastructure and budget"]
  R --- F
```

### What each extra nine costs
Each extra "nine" of availability cuts allowed downtime **tenfold**. Downtime = (1 − availability) × total time.

| Availability | Downtime per month | Usually needs |
| --- | --- | --- |
| 99% | ≈ 7.2 hours | One instance |
| 99.5% | ≈ 3.6 hours | Good backups, off-hours deploys |
| 99.9% | ≈ 43 minutes | ≥ 2 instances, DB failover |
| 99.99% | ≈ 4.3 minutes | Seconds-level failover, 24/7 on-call |

### Pragmatic, with doors open
Solve the problem you **have or will have soon** with real data, not "we might need it next year". But keep clear **module boundaries** so you can split later.

```mermaid
flowchart TD
  A["Lean MVP in a few weeks"] --> B["Real customers, real traffic"]
  B --> C["Fix measured problems"]
  C --> D["Tight modules, own data"]
  D -->|"trigger threshold hit"| E["Split the module out"]
```

### The modern architect
No more ivory-tower diagrams: the architect **codes, decides and lives with the results** alongside the team; often it's a function in the team more than a title.

- The glue between developers, testers and business
- Understands the domain; broad enough to join the pieces
- Records why decisions were made, rejected options too
- Dares to say "stop" when a decision goes wrong

### Case: a clinic SaaS
Put the drivers in one table and **read the architecture off it**. Here every driver points one way: one deployment unit with tight modules, managed infrastructure.

| Driver | Value | Reading |
| --- | --- | --- |
| Deadline | 2 months | No distributed platform |
| Law | Medical data in the EU | Encryption, audit log, EU region |
| Availability | 99.5% | One zone, good backups suffice |
| Load | Peak ~7 RPS | One instance, one PostgreSQL |

### Remember
- Ask stakeholders for numbers, not just a feature list.
- Quality attributes decide the shape of the architecture.
- Nobody optimises every quality attribute; pick a few.
- Module boundaries last when they match team boundaries (Conway).
### Interview points
- How long can 99.9% be down? → About 8.8 hours a year, 43 minutes a month.
- PM wants the MVP a month earlier? → Yes, but cut features; show the consequences.
- Simple without closing the future? → Tight modules, a written trigger for splitting.
### Common mistakes
- Following the microservices or Kubernetes hype when no driver demands it.
- Agreeing to "just one more nine" without moving deadline or scope.
- Applying a good pattern everywhere without naming the driver behind it.
::::

A team of four takes on software for a few clinics in Europe that keep their appointments in spreadsheets. The deadline is two months. At the first meeting someone draws six microservices on Kubernetes, "so we can scale later", and everyone finds it reasonable. When the two months are up, there is still no version for the clinics to try.

In that meeting, nobody asked for a single number.

## Keep asking until you get a number

How many users? Three to five clinics, about 100 staff, each doing around 200 actions a day. That's 20,000 requests a day, and spread over eight working hours it comes to 0.7 a second. Take ten times that for the peak and you get 7. One instance and one PostgreSQL carry that with ease.

How long may it be down? The clinics accept 99.5%, which is about 3.6 hours a month. One zone with good backups will do. Medical data has to stay in the EU and follow GDPR, so you need encryption, an audit log, and the right region from day one.

The things that force an architecture into its shape are called architectural drivers. Books sort them into four groups: what the system must do, business constraints like deadline and money, technical constraints like "it has to be Java", and quality attributes, meaning how good it has to be. The last group is the one people miss, because the client says "fast" and "stable" and everyone nods. Keep asking until you get something like "the report takes at most 7 seconds at peak". The same ten features may run on one server or need three regions, depending on the numbers in that group.

Read it all back and no driver asks for six services. What to build is one application deployed as one unit, five modules along business lines, one managed PostgreSQL, and a schema per module.

## What one more nine costs

Drivers pull on each other. Take a plan with 10 features, 3 months and 99% availability. If the client wants it a month earlier, drop features. If the client adds a feature that must be there, move the deadline.

And when the client says "let's make it 99.9%", it sounds like changing one digit. The time you may be down falls from 7.2 hours to 43 minutes a month. For that you need at least two instances, a database that fails over to a standby by itself, and deploys that don't stop anything. At 99.99% you have 4.3 minutes, too short for anyone to open a laptop, so everything has to switch over within seconds and someone has to be on call day and night.

Saying this before agreeing is the architect's job, whether or not anyone on the team has that title. Don't answer "we can't". Say yes, name the price, and let the client choose.

## Simple without locking yourself in

Starting simple slides easily into being careless. If every module reads every other module's tables, then by the time you need to split, untangling them is more work than a rewrite. So boundaries are the one thing I don't save on: modules call each other through interfaces, and nobody touches anybody else's schema.

Then write down when you will look at it again, for example "over 300 clinics, or a second team". That sentence goes in an ADR, a one-page record of the decision with the rejected options and the reasons. Thanks to it, when someone brings up Kubernetes again in six months, the team looks at the numbers and doesn't have the argument all over again. When measurements show that a module needs to scale or deploy on its own, split it out. "Other companies use it" isn't enough.

An AI drafts the driver table and the ADR quickly. It does like to write "high performance" where there should be a number, and when you see that, go back and ask the client.

To practise weighing two options, read [trade-off analysis like a senior](https://steelreed.com/en/posts/phan-tich-trade-off-nhu-senior/).

## Exercises

### Exercise 1: A driver changes mid-project

One month in, a chain of 80 clinics wants to sign and asks for 99.9%, with the deadline unchanged. The AI suggests "split into 5 microservices to handle the load". What do you make of it, and what do you tell the business side?

::::deep[Solution to Exercise 1]
Work out the new load first: about 85 clinics × 20 staff × 200 actions is 340,000 requests a day, with a peak around 120 a second. A monolith still carries that, so load is no reason to split.

What really changes the architecture is 99.9%, or 43 minutes a month. You need at least 2 stateless instances in 2 zones, PostgreSQL with a standby that takes over by itself, deploys that replace one instance at a time, migrations that add first and remove later, alerts, and someone on call.

Give the business side two choices. Keep the deadline, and the first version has 3 modules, scheduling, treatment and billing, with prescriptions and records sync in the next phase. Or have all 5 modules and move the date by a month. Both come with the extra infrastructure cost. Once they choose, record it as an ADR.
::::

### Exercise 2: Find the unneeded component

Take a project you're working on, write its driver table with numbers, then point to one component that no driver asks for.

::::deep[Hint for Exercise 2]
Common ones: Redis as a cache when the table has 20,000 rows and p95 is already 40 ms; Kafka only to send email, when an outbox table and a scheduled job would do; Kubernetes for one service with one instance.

For each component, ask: if we take it out, which driver is violated? If you can't name one, take it out.
::::

## Useful phrases for interviews

- "Before we pick a style, let's list the architectural drivers."
- "The two-month deadline is our hardest business constraint."
- "Availability is the quality attribute that shapes this design the most."
- "Moving the deadline earlier means we trade off scope."
- "Microservices aren't a silver bullet; they mainly solve a team-scaling problem."
- "A pragmatic first version is a modular monolith on managed Postgres."
- "Clear module boundaries keep our options open."
- "Going from three nines to four means failover has to be automatic."
- "I optimise for removability, so a bad idea is cheap to drop."
- "Because of Conway's law, I align module boundaries with team boundaries."

---

Reference: *Master Software Architecture: A Pragmatic Guide* by Maciej "MJ" Jedrzejewski (2024). The estimates, the availability table, the exercises and their solutions are not from the book.

---
title: "Pragmatic software architecture: architectural drivers, the architect's role and context-driven decisions"
description: "The four groups of architectural drivers (functional requirements, business constraints, technical constraints, quality attributes), why they pull on each other, how to stay pragmatic without closing doors, the modern architect's role, and a clinic SaaS case worked end to end."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [software-architecture, architectural-drivers, quality-attributes, pragmatism, architect-role]
---

:::summary
```mermaid
flowchart LR
  D["Drivers with numbers"] --> K["Architecture"]
  F["Functional"] --> D
  B["Business constraint"] --> D
  T["Technical constraint"] --> D
  Q["Quality attribute"] --> D
```

- Architecture is chosen by four groups of **architectural drivers**, and their numbers.
- The four groups **pull on each other**: change one and at least one other must change.
- Each extra "nine" of availability cuts allowed downtime tenfold and needs more infrastructure.
- Pragmatic = solve today's problem from real data, **keep doors open** with module boundaries.
- Trap number one: microservices, Kubernetes when no driver asks for them.

**Read on if:** you must defend "simple first" to someone who wants microservices.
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

## 1. The problem

A team of 4, a 2-month deadline, under 10 requests/second. Someone proposes 6 microservices on Kubernetes "so we can scale later". Two months on there is still no MVP.

## 2. Key idea

An **architectural driver** is what forces the architecture into this shape and not another. There are four groups:

| Group | What it is | Example |
| --- | --- | --- |
| **Functional requirement** | What the system must do | "Book an appointment" |
| **Business constraint** | Time, people, money, law | "Done in 2 weeks", "3 devs", GDPR |
| **Technical constraint** | Mandated technology | "Runs on the internal platform", "written in Java" |
| **Quality attribute** | How well | "Availability ≥ 99.5%", "report ≤ 7 seconds at peak" |

**Quality attributes** decide the shape: the same 10 features can run on one server or need three regions, depending on the numbers. So **ask for numbers** in the first meeting.

### 2.1 Why can't we have it all?

Drivers pull on each other. Plan: 10 features, 3 months, 99% availability.

| Change | Forced consequence |
| --- | --- |
| MVP one month earlier | Cut features |
| 99% → 99.9% | More infrastructure; or move the deadline, or cut features |
| One more mandatory feature | Move the deadline |

::::deep[Computing allowed downtime]
Allowed downtime = (1 − availability) × time.

| Availability | Downtime/month | Usually needs |
| --- | --- | --- |
| 99% | ≈ 7.2 hours | One instance |
| 99.9% | ≈ 43 minutes | ≥ 2 instances, DB failover, zero-downtime deploys |
| 99.99% | ≈ 4.3 minutes | Failover in seconds, 24/7 on-call |
::::

### 2.2 What does pragmatic mean?

Solve today's problem (or the next few weeks') from **observed data**, not "we might need it next year". But **keep options open**: clear module boundaries, each module owning its data.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| One deployment unit, strict modules | Small team, moderate load, near deadline | Several teams need independent deploys |
| Split a service | One module needs its own scaling or deploys, with data | "Other companies use it" |

The **architect** is a function inside the team: understand the business, state the cost before committing, dare to say "stop".

## 3. Worked example: a clinic SaaS

Replace spreadsheets for 3–5 private clinics in Europe.

| Driver | Value | Reading |
| --- | --- | --- |
| Deadline | 2 months | No distributed platform |
| Law | Medical data in the EU (GDPR) | Encryption, audit log, EU region |
| Availability | 99.5% (≈ 3.6 hours/month) | One zone, good backups |
| Scale | 100 staff × 200 actions/day | ≈ 0.7 requests/second, peak ~7 |

Conclusion: **one deployment unit**, 5 business modules, one managed PostgreSQL, **a schema per module**. Record a **trigger threshold**: "over 300 clinics or a second team, and we revisit".

## 4. Working with AI

**Delegate to AI:** drafting the driver table and ADR, computing load and downtime.

**Check yourself:**

- [ ] Every quality attribute has a number, not "fast" or "stable".
- [ ] Every component (cache, broker, separate service) points to the driver that needs it.
- [ ] The ADR lists rejected options and why.
- [ ] It states assumed limits and a revisit threshold.

## 5. Exercises

### Exercise 1: A driver changes mid-project

One month in, a chain of 80 clinics wants to sign and demands 99.9%; the deadline stays. AI proposes "split into 5 microservices to handle the load". Assess it and make a proposal to the business.

::::deep[Solution to Exercise 1]
- **New load:** ~85 clinics × 20 staff × 200 actions ≈ 340,000 requests/day, peak ~120 RPS. Still fits a monolith; load is **not** a reason to split.
- **99.9%** (43 minutes/month) is what changes the architecture: ≥ 2 stateless instances in 2 zones, PostgreSQL with an automatic-failover standby, rolling deploys, expand/contract migrations, alerts and on-call.
- **To the business:** keep the deadline and ship 3 modules (scheduling, treatment, billing), moving prescriptions and national records sync to phase 2; or all 5 modules and one more month. Include the added infrastructure cost. Record it as an ADR.
::::

### Exercise 2: Find the unneeded component

For a project you're on: write the driver table with numbers, then point to one component no driver asks for.

::::deep[Hint for Exercise 2]
Common unneeded parts: a Redis cache when the table has 20,000 rows and p95 is already 40 ms; Kafka just to send email when an outbox table and a scheduled job would do; Kubernetes for one service with one instance. The test: "if we remove it, which driver is violated?" If you can't name one, remove it.
::::

## Summary

- Four driver groups: functional, business constraint, technical constraint, quality attribute.
- Quality attributes with numbers decide the architecture's shape.
- Each extra nine: allowed downtime drops tenfold, infrastructure grows.
- Changing one driver forces another.
- Simple first, strict module boundaries, a recorded threshold for splitting.

Further reading: [Trade-off analysis like a senior](/en/posts/phan-tich-trade-off-nhu-senior).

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

Reference: *Master Software Architecture: A Pragmatic Guide* by Maciej "MJ" Jedrzejewski (2024); the estimates, the availability table, the exercises and their solutions are my own.

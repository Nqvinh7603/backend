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
### The four groups of architectural drivers
**Architectural drivers** are the requirements and constraints that decide a system's architecture. The most forgotten group is **quality attributes**.

- Functional requirements say what the system must do
- Business constraints cover deadline, people, budget, law (GDPR)
- Technical constraints cover the existing platform and mandated language
- Quality attributes say how good it must be, like 99.5% availability

### Architectural drivers constrain each other
When one driver changes, another has to change with it. An MVP one month earlier with the same people means cutting features.

```mermaid
flowchart TD
  F["Feature scope"] --- T["Deadline"]
  T --- Q["Quality attributes"]
  Q --- R["Infrastructure and budget"]
  R --- F
```

### Allowed downtime at each availability level
Each extra nine of availability cuts the allowed downtime tenfold. The formula is downtime = (1 − availability) × total time.

| Availability | Downtime per month | Usually needs |
| --- | --- | --- |
| 99% | ≈ 7.2 hours | One instance |
| 99.5% | ≈ 3.6 hours | Good backups, off-hours deploys |
| 99.9% | ≈ 43 minutes | ≥ 2 instances, DB failover |
| 99.99% | ≈ 4.3 minutes | Failover within seconds, 24/7 on-call |

### Start with a modular monolith, split services later
Solve the problem you have now or will have soon, based on real data. Keep clear **module boundaries** so you can split later.

```mermaid
flowchart TD
  A["Lean MVP in a few weeks"] --> B["Real customers, real traffic"]
  B --> C["Fix measured problems"]
  C --> D["Tight modules, own data"]
  D -->|"trigger threshold hit"| E["Split the module out"]
```

### The role of a software architect
The architect codes, decides and answers for the results together with the team. Many teams have someone in this role without a separate title.

- Helps developers, testers and the business understand each other
- Understands the domain and sees the whole system
- Records reasons and rejected options in an **ADR**
- Asks the team to stop when a decision turns out wrong

### Example: choosing an architecture for a clinic SaaS
Put the drivers in one table and work out the architecture from it. These numbers call for one deployable application with clear modules and managed PostgreSQL.

| Driver | Value | Conclusion |
| --- | --- | --- |
| Deadline | 2 months | No distributed platform |
| Law | Medical data in the EU | Encryption, audit log, EU region |
| Availability | 99.5% | One zone, good backups suffice |
| Load | Peak ~7 RPS | One instance, one PostgreSQL |

### Remember
- Ask stakeholders for numbers, not just a feature list.
- Quality attributes decide the shape of the architecture.
- Nobody optimises every quality attribute; pick a few.
- Module boundaries are easier to keep when they match team boundaries (Conway's law).
### Interview points
- How much downtime does 99.9% allow? → About 8.8 hours a year, 43 minutes a month.
- What if the PM wants the MVP a month earlier? → Agree, and list the features that have to go.
- How do you keep a simple version splittable? → Keep module boundaries and write down when to split.
### Common mistakes
- Using microservices or Kubernetes because they are popular when no driver demands it.
- Agreeing to one more nine without moving deadline or scope.
- Applying a good pattern everywhere without naming the driver behind it.
::::

A team of four takes on appointment software for a few clinics in Europe, due in two months. At the first meeting someone draws six microservices on Kubernetes, "so we can scale later", and nobody asks for a single number. When the two months are up, there is still no version for the clinics to try.

## Defining architectural drivers with numbers

**Ask about users, allowed downtime and legal constraints first. Those numbers decide the architecture.**

| Driver | Number | Conclusion |
| --- | --- | --- |
| Load | 100 staff × 200 actions = 20,000 requests a day. Over eight hours that is 0.7 a second, or 7 at a tenfold peak | One instance, one PostgreSQL |
| Allowed downtime | 99.5%, about 3.6 hours a month | One zone, good backups |
| Law | Medical data in the EU, under GDPR | Encryption, audit log, the right region from day one |

No driver asks for six services. Build one application deployed as one unit (a modular monolith): five modules along business lines, one managed PostgreSQL, a schema per module.

The requirements and constraints that decide the architecture are called architectural drivers, in four groups:

- What the system must do.
- Business constraints: deadline, money.
- Technical constraints: "it has to be Java".
- Quality attributes: how good it has to be. People miss this group, because the client says "fast" and everyone nods. Keep asking until you get "the report takes at most 7 seconds at peak".

## The cost of raising availability to 99.9% and 99.99%

**One more 9 brings extra infrastructure, time and on-call work, so explain the cost before you agree.**

| Availability | Downtime allowed a month | What you need |
| --- | --- | --- |
| 99% | 7.2 hours | The level in the original plan |
| 99.9% | 43 minutes | At least two instances, automatic database failover, deploys without interruption |
| 99.99% | 4.3 minutes | Failover within seconds and someone on call day and night, because there is no time to fix it by hand |

Other drivers pull on each other too. With 10 features in 3 months, a client who wants it a month earlier has to drop features, and one more must-have feature moves the deadline.

Rather than refusing, say it can be done, explain the extra cost and time, and let the client choose.

## Keeping module boundaries and writing ADRs for a later split

**A simple first version still needs strict module boundaries, or splitting it later takes more work than a rewrite.**

1. Modules call each other through interfaces, and nobody touches anybody else's schema.
2. Write an ADR: one page with the decision, the rejected options and the reasons.
3. In the ADR, say when to look again, for example "over 300 clinics, or a second team".
4. Split only when measurements show a module needs to scale or deploy on its own. "Other companies use it" isn't enough.

An AI drafts the driver table and ADR quickly, but likes to write "high performance" where there should be a number. When you see that, go back and ask the client.

To practise weighing two options, read [trade-off analysis like a senior](https://steelreed.com/en/posts/phan-tich-trade-off-nhu-senior/).

## Exercises

### Exercise 1: The client asks for 99.9% availability mid-project

One month in, a chain of 80 clinics wants to sign and asks for 99.9%, with the deadline unchanged. The AI suggests "split into 5 microservices to handle the load". What do you make of it, and what do you tell the business side?

::::deep[Solution to Exercise 1]
Work out the new load first: about 85 clinics × 20 staff × 200 actions is 340,000 requests a day, with a peak around 120 a second. A monolith still carries that, so load is no reason to split.

What really changes the architecture is 99.9%, or 43 minutes a month. You need at least 2 stateless instances in 2 zones, PostgreSQL with a standby that takes over by itself, deploys that replace one instance at a time, migrations that add first and remove later, alerts, and someone on call.

Give the business side two choices. Keep the deadline, and the first version has 3 modules, scheduling, treatment and billing, with prescriptions and records sync in the next phase. Or have all 5 modules and move the date by a month. Both come with the extra infrastructure cost. Once they choose, record it as an ADR.
::::

### Exercise 2: Find a component that no driver asks for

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

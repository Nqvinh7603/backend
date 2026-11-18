---
title: "Architecture docs part 1: arc42, the C4 model, runtime/deployment views and docs-as-code"
description: "When architecture documentation is worth writing (the (Cx − Cy) > Cmd rule), arc42's 12 sections and a trimmed template, the four levels of the C4 model, runtime views per use case including failure paths, deployment views per environment, and keeping docs alive with docs-as-code."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [arc42, c4-model, runtime-view, docs-as-code]
---

> **Architecture docs** series: **1. arc42, C4 and docs-as-code** · [2. ADRs, quality requirements and an address component example](/en/posts/adr-va-quality-requirement)

Code tells you what a system *does*. It doesn't tell you what it *must achieve* (1,500 TPS? p99 under 300 ms?), *why* it uses PostgreSQL rather than MongoDB, which options were rejected and for what reason, or which risks the team has knowingly accepted. Six months later a newcomer (or you) sees the result without the reasoning, and either is too scared to change anything or changes it and breaks the very constraint that shaped the design.

This series covers the common toolkit for writing down what code can't say. Part 1: when it's worth writing, arc42 (the frame for the whole document), C4 (how to draw diagrams), runtime and deployment views, and docs-as-code so the docs don't rot. [Part 2](/en/posts/adr-va-quality-requirement): ADRs (recording decisions), quality requirements (turning "fast" and "stable" into numbers), the risk register, and a sample solution design for an address component. Per-endpoint API documentation is covered in [Async jobs, Idempotency-Key and API docs](/en/posts/rest-api-async-job-va-idempotency-key).

## 1. Why (and when) to write architecture docs

Four practical goals:

- **Knowledge sharing**: newcomers onboard in days instead of weeks of asking around.
- **Teamwork**: several teams share the same understanding of a service boundary or a data flow.
- **Analysis**: put the architecture next to the requirements and check it meets them before building.
- **Communication**: with product, security, ops and partners, each of whom needs a different level of detail.

The course template offers a neat economic rule: **write documentation when (Cx − Cy) > Cmd**, where Cx is the cost without docs, Cy the cost with docs, and Cmd the cost of writing and maintaining them. Example: every newcomer spends 3 days asking about the payment flow (Cx); with docs it takes 1 day (Cy); the team hires 6 people a year, saving 12 person-days; if writing takes 3 days and updating takes 2 days a year (Cmd = 5), it's worth it. An internal script two people use is not.

:::tradeoff[How much documentation is enough]{level=senior}
- **Too little** (just code and a README): decisions get forgotten, the same debate comes back every quarter, newcomers break constraints they never knew about.
- **Too much** (an 80-page document describing every class): nobody reads it, nobody updates it, and wrong docs are worse than none because readers trust them.
- **The balance**: write down what is *durable* and *can't be derived from the code*: goals and constraints, context and boundaries, decisions and their reasons (ADRs), quality requirements, risks. Leave whatever changes with every commit (classes, fields) to the code and generated tooling. Apply the (Cx − Cy) > Cmd rule per section, not to the document as a whole.
:::

## 2. arc42: a 12-section frame

arc42 is an open-source template for architecture documentation with 12 sections:

| # | Section | Answers |
| --- | --- | --- |
| 1 | Introduction and Goals | What the system is for, the 3–5 most important quality goals, who the stakeholders are |
| 2 | Constraints | Things you don't get to choose: mandated technology, regulation, budget, deadlines |
| 3 | Context and Scope | The system boundary, which people and systems talk to it (business and technical) |
| 4 | Solution Strategy | The few fundamental decisions that shape everything else |
| 5 | Building Block View | Static decomposition: containers, components (C4 levels 2 and 3) |
| 6 | Runtime View | How the blocks cooperate in each important scenario |
| 7 | Deployment View | Which infrastructure and environments it runs on |
| 8 | Crosscutting Concepts | Conventions everywhere: logging, security, error handling, idempotency, i18n |
| 9 | Architecture Decisions | The ADRs |
| 10 | Quality Requirements | The quality tree and measurable quality scenarios |
| 11 | Risks and Technical Debts | Known risks, technical debt, and plans to deal with them |
| 12 | Glossary | Business and technical terms |

:::til[arc42 doesn't require you to fill in all 12 sections]{level=mid}
arc42 is a checklist so you *don't forget* things, not a form to complete. Its authors encourage leaving out sections that add no value for your system, starting lean and filling in over time. The biggest win is that every document in the company has the same structure: readers know decisions always live in section 9 and risks in section 11.
:::

## 3. A trimmed template for everyday use

The course template folds arc42 into parts that are easy to write for a solution design:

1. **General**: introduction; requirements (functional and non-functional); objectives; constraints; **context** (a context diagram plus a table of related components/systems: name, role, owning team); **scope** (in scope and *out of* scope, the latter just as important).
2. **Solution design**: a description of the solution; a tech stack table **with versions** (Java 21, Spring Boot 3.3, PostgreSQL 16...), because "we use Kafka" and "we use Kafka 2.8 with ZooKeeper" are very different operational stories.
3. **System architecture**: a logical view in C4 (containers, components); runtime views (one sequence diagram per use case); a deployment view (dev, staging, prod).
4. **ADR table**.
5. **Quality requirements table**.
6. **Risks & technical debt**.
7. **Glossary** and **change history** (who changed what, when and why).

Mapping to arc42: General ≈ sections 1–3, Solution design ≈ section 4, System architecture ≈ sections 5–7, and the rest matches sections 9–12. Section 8 (crosscutting) isn't in the template; I usually add a short part for conventions like the error format, idempotency and logging/tracing.

A good ADR records more than the chosen option. When the decision came from scoring several options, also record the **weight** of each criterion (latency, cost, time to market) and the **revisit conditions** ("revisit when load exceeds X", "when the team has someone to run Kafka"), so that when the context changes, the next person knows why the old decision made sense and when to change it. How to agree on weights before scoring, and the ideality formula for scoring, are in [Analysing trade-offs like a senior](/en/posts/phan-tich-trade-off-nhu-senior).

## 4. The C4 model: four zoom levels

C4 (by Simon Brown) draws architecture at four levels, each zooming into part of the one above:

| Level | Name | Shows | Audience |
| --- | --- | --- | --- |
| 1 | System Context | Your system as one box, surrounded by users and external systems | Everyone, including non-technical people |
| 2 | Container | Runnable/deployable units: apps, services, databases, queues, and the protocols between them | Developers, ops, architects |
| 3 | Component | Inside one container: the main modules and their responsibilities | That container's developers |
| 4 | Code | Classes, tables (UML, ERD) | Rarely worth drawing by hand; let the IDE generate it |

:::pitfall[Numbering diagrams C0–C4 muddles the C4 model's levels]{level=mid}
The course template calls the context diagram "C0/C1" and the following levels C2 (container), C3 (component), C4 (code). That numbering is misleading: the "C4" in the model's name means **four Cs** (Context, Containers, Components, Code), not "level 4", and the levels are numbered 1–4 as in the table above. There is no "level 0"; the closest thing is the *System Landscape diagram*, a supplementary diagram showing many of the company's systems together. In docs, refer to the levels by name (Context, Container, Component) so nobody has to guess.
:::

An example context and container view for a customer onboarding system with an address component (levels 1 and 2 merged into one picture for brevity):

```mermaid
flowchart LR
    customer["Customer<br/>(mobile app, web)"]
    ops["Operations staff<br/>(back office)"]
    subgraph platform["Onboarding system"]
        gw["API Gateway<br/>routing, auth"]
        onboarding["Onboarding Service<br/>Java 21, Spring Boot"]
        address["Address Service<br/>normalises, verifies addresses"]
        db[("PostgreSQL<br/>address, profile")]
        bus[["Kafka<br/>address-events"]]
    end
    master["Administrative-area master data<br/>(external system)"]
    ocr["Proof-of-residence reader<br/>(external system)"]
    customer -->|HTTPS/JSON| gw
    ops -->|HTTPS/JSON| gw
    gw --> onboarding
    onboarding -->|REST: create, fetch address| address
    address -->|JDBC| db
    address -->|REST: look up province/district/ward| master
    address -->|REST: extract address from image| ocr
    address -->|publish AddressVerified| bus
```

Rules that make a diagram readable without its author standing next to it: every box has a **name, technology and responsibility**; every arrow has a **label** saying what it does and over which protocol; there's a legend for shapes and colours; and each diagram sits at **one** zoom level.

## 5. Runtime view: one sequence diagram per use case

The building block view shows *what exists*; the runtime view shows *how the pieces cooperate*. Draw one diagram per important use case, failure paths included, because that's where reviewers find problems.

```mermaid
sequenceDiagram
    participant App as Mobile app
    participant On as Onboarding Service
    participant Ad as Address Service
    participant MD as Master data
    participant DB as PostgreSQL
    App->>On: Submit manually entered address (request_id)
    On->>Ad: POST /v1/addresses
    Ad->>DB: INSERT ... ON CONFLICT (request_id) DO NOTHING
    alt request_id already exists
        Ad-->>On: 200, stored address
    else first time
        Ad->>MD: Check province/district/ward exist and nest correctly
        alt valid
            Ad->>DB: verify_status = VERIFIED, version + 1
            Ad-->>On: 201, VERIFIED
        else invalid or master data timeout
            Ad->>DB: verify_status = FAILED or UNVERIFIED, store reason, attempts + 1
            Ad-->>On: 201, user must fix it or it is re-verified later
        end
    end
```

The "master data timeout" branch forces a question the happy path hides: do we store `UNVERIFIED` and let the user continue (fail-open), or block onboarding (fail-closed)? That's a business decision, so it deserves an ADR (see [part 2](/en/posts/adr-va-quality-requirement)).

## 6. Deployment view

Write down what runs in each environment, how many instances, and where they differ:

| | Dev | Staging | Production |
| --- | --- | --- | --- |
| Address Service | 1 pod | 2 pods | 3–10 pods, HPA on CPU, 2 zones |
| PostgreSQL | Shared container | Managed, 1 instance | Managed, primary + 1 synchronous standby + 1 read replica |
| Kafka | 1 broker | 3 brokers | 3 brokers, RF 3, `min.insync.replicas=2` |
| Master data | Mock (WireMock) | Provider sandbox | Production endpoint, 800 ms timeout |
| Data | Fake seed | Anonymised copy | Real |

:::pitfall[A deployment view that hides where staging differs from production]{level=mid}
The two most common sources of "works in staging, dies in prod" are external dependencies (staging calls a mock or sandbox with generous timeouts, prod calls the real endpoint with an 800 ms timeout) and data (staging has a few thousand rows, prod has tens of millions, so query plans look completely different). The deployment view must spell out each such difference, along with instance counts and HA setup, so reviewers know what a staging test result does and doesn't tell them about production.
:::

## 7. Docs-as-code

Treat documentation like code: write it in Markdown/AsciiDoc in the repo, draw diagrams as text (Mermaid, PlantUML, Structurizr DSL), review it through pull requests, and have CI build a static site and check for dead links.

:::tradeoff[Text-based diagrams (diagram-as-code) vs drag-and-drop tools]{level=mid}
- **Text** (Mermaid, PlantUML, Structurizr DSL): diffable in PRs, changed in the same commit as the code, no "master file" sitting on someone's laptop. Structurizr also generates several C4 views from *one* model, so the diagrams never contradict each other. Cons: automatic layout is sometimes ugly, and polished presentation diagrams are hard.
- **Drag-and-drop** (draw.io, Excalidraw, Figma): pretty and fast for workshops and slides. Cons: binary or XML files are hard to review, each diagram is a separate drawing so they drift apart, and usually nobody updates them.
- Use text for diagrams that live in architecture docs; use drag-and-drop for discussions, then move the outcome into text. (draw.io's `.drawio.svg` files kept in the repo are a middle ground.)
:::

A few ways to stop docs from going stale: keep `docs/` next to the code and add "update docs if needed" to the PR template; make an ADR mandatory for architectural changes in the review checklist; generate the mechanical parts (API spec, ERD) from code; and enforce architecture rules with automated tests (ArchUnit for Java) so the component diagram isn't just wishful thinking.

## Exercises

### Exercise 1: A container diagram for your pet project

Task (paraphrased): draw a C4 Container diagram for the homestay booking project (app, API, database, cache, payment gateway).

Solution: boxes `Web app (React)`, `Booking API (Spring Boot)`, `PostgreSQL + PostGIS`, `Redis (search cache)`, external systems `Payment gateway`, `Email provider`; labelled arrows: "HTTPS/JSON: search, book", "JDBC", "RESP: read/write cache", "HTTPS redirect + IPN", "SMTP/API: send confirmations". Check: every box has a technology and a responsibility, and there are no classes or tables (those belong to another level).

## Interview questions

### Junior

:::interview[What is arc42 and what is it for?]{level=junior}
An open-source template for architecture documentation with 12 sections: goals, constraints, context, solution strategy, building blocks, runtime, deployment, crosscutting concepts, decisions, quality requirements, risks, glossary. You don't have to fill in every section; the main value is that every document shares the same structure, so readers know where to look.
:::

:::interview[What are the levels of the C4 model?]{level=junior}
System Context (the system as one box with its users and external systems), Container (deployable units such as apps, services, databases, queues), Component (modules inside one container), and Code (classes, tables). Each level zooms into part of the one above; the Code level is rarely worth drawing by hand.
:::

### Mid

:::interview[How does a runtime view differ from a building block view?]{level=mid}
The building block view is the static structure: which containers and components exist and how they depend on each other. The runtime view shows how they cooperate in each scenario, usually as a sequence diagram, including error and timeout paths. Many problems (chains of synchronous calls, missing idempotency, fail-open vs fail-closed) only become visible in the runtime view.
:::

:::interview[What makes a good architecture diagram?]{level=mid}
It stays at one zoom level; every box has a name, technology and responsibility; every arrow is labelled with what it does and over which protocol; there's a legend for shapes and colours; and your own system is clearly distinguished from external ones. A reader should understand it without the author explaining it.
:::

### Senior

:::interview[How do you keep architecture documentation from going stale?]{level=senior}
Docs-as-code: docs and text-based diagrams in the repo, reviewed in the same PR as the code, with CI building them and checking links. Hand-write only the durable parts (goals, constraints, decisions, quality requirements) and generate the mechanical parts from code (API spec, ERD). Put ADRs and doc updates on the review checklist. Enforce architecture rules with tests (ArchUnit) so the component diagram is executed, not just hoped for. Give docs an owner and a review date.
:::

:::interview[When should you not write architecture documentation?]{level=senior}
When writing and maintaining it costs more than it saves: an internal script with few users, a throwaway prototype, or anything that changes with every commit and is already clear from the code. Even for small systems, though, a few-line ADR for a hard-to-reverse decision (the database, service boundaries, the money data model) is almost always worth it.
:::

## Useful phrases for interviews

- "Code shows what the system does; the docs capture why, and what it has to achieve."
- "I only document what's durable and can't be derived from the code; the rest gets generated."
- "We follow the arc42 structure loosely, so everyone knows decisions live in section nine."
- "Let me start with the context diagram, then zoom into the containers that matter for this change."
- "Every arrow on the diagram says what flows over it and which protocol it uses."
- "The runtime view includes the timeout path, because that's where the real design question is."
- "The deployment view calls out where staging differs from production, so we know what our load test proves."
- "Our diagrams are Mermaid in the repo, so they're reviewed in the same pull request as the code."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.

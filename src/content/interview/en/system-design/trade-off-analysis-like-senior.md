---
title: "What is a trade-off, and how do you analyse trade-offs like a senior engineer?"
level: mid
access: pro
order: 120
tags: [trade-off, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [defend-design-trade-offs-in-interview, resolve-kafka-vs-rabbitmq-disagreement, problem-definition-5-whys-root-cause]
---

## Short answer

A trade-off is when improving one property worsens another; a cache lowers latency but raises the risk of stale data. A senior doesn't just pick a balance point: they make the criteria explicit for the context, compare options with numbers, choose the simplest "good enough" option, record why, and where possible redesign to remove the conflict instead of compromising.

## Deep dive

Two kinds of trade-off:

- **Dimensional**: one option, turning one knob moves another: a bigger batch size raises throughput and latency; a longer TTL raises hit rate and staleness.
- **Alternative**: choosing between discrete options: Kafka or RabbitMQ, SQL or NoSQL, monolith or microservices. Compare them with a weighted criteria table.

A compact process: define goals and constraints → list 2–3 options → compare on criteria (correctness, latency, operational cost, team familiarity, reversibility) → choose and write an ADR → define signals that would trigger revisiting the decision.

Resolving the conflict instead of compromising: if you need both fast writes and fast reads, separate the write and read paths (CQRS, outbox + read model). If you want testable logic that still does I/O, use functional core, imperative shell: a pure business core with no I/O, an outer shell handling the database and network. TRIZ calls this moving towards "ideality": maximum benefit, minimum cost and harm.

"Boring technology": many teams pick familiar tech (Postgres, Redis, Kafka) because the risks are known, documented and operable; each new technology spends an "innovation token", so use them only where they create a real advantage.

## Tips & follow-ups

- Always say "in this context": there is no universally right choice.
- Senior signal: state the cost of reversing the decision and the conditions that would change your mind.
- Follow-up: "Tell me about a trade-off you resolved" — prepare a real example with before/after numbers.
- **Common misconception:** listing pros and cons is trade-off analysis. You must tie it to concrete requirements and conclude what you choose and what you give up.

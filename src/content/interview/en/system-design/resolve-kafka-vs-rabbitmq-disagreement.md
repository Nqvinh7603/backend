---
title: "Two seniors on your team disagree on Kafka vs RabbitMQ. How do you resolve it and review a queue design?"
level: senior
access: pro
order: 160
tags: [trade-off, messaging, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, defend-design-trade-offs-in-interview]
---

## Short answer

Shift the debate from "which technology is better" to "what are our requirements": agree on criteria (ordering, replay, throughput, routing, operational familiarity) and their weights first, then score each option, running a spike to measure if needed. Record the decision in an ADR with conditions for revisiting it; the decision owner breaks a tie when data doesn't. When reviewing a queue design, walk a checklist: ordering, duplication, message relationships, flow direction, consistency, retry/DLQ and lag monitoring.

## Deep dive

| Criterion | Kafka | RabbitMQ |
|---|---|---|
| Model | Durable log, consumers own offsets | Broker pushes, deletes on ack |
| Replay | Yes, within retention | No (except streams) |
| Ordering | Within a partition | Within a queue, single consumer |
| Throughput | Very high (100K+/s) | Moderately high, low latency |
| Routing | Simple, by topic/key | Flexible: exchanges, routing keys |
| Fits | Event streaming, CDC, many independent consumers | Task queues, RPC, complex routing |

Queue review checklist:

- **Order**: is ordering needed, by which key; is the partition key right?
- **Duplication**: at-least-once means consumers must be idempotent (dedup key, upsert).
- **Relationship**: how are dependent messages (create before update) handled when they arrive out of order?
- **Direction**: who owns the topic, are there event loops?
- **Consistency**: are the DB write and the message send atomic (outbox pattern)?
- **Operations**: retry with backoff, a DLQ and a process for it, alerts on consumer lag, schema evolution.

## Tips & follow-ups

- Senior signal: "disagree and commit" after the decision, with objective signals for revisiting it.
- Ask about real operating cost: which cluster has the team run in production, is a managed service available?
- Follow-up: "What if we need both?" Possible, but every added system means more on-call and knowledge to maintain.
- **Common misconception:** Kafka is always better because it's faster. For a task queue needing routing and per-message acks, RabbitMQ is often simpler.

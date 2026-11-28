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

Move the debate from **"which technology is better"** to **"what are our requirements"**: agree on **criteria and weights** first (ordering, replay, throughput, routing, operational familiarity), score each option, and **run a spike to measure** where needed. Record the decision in an **ADR** with conditions for revisiting; if the data is a tie, the decision owner calls it.

## 1. How do Kafka and RabbitMQ differ?

| Criterion | Kafka | RabbitMQ |
|---|---|---|
| Model | Durable log, consumers track their own offsets | Broker pushes messages, deletes on ack |
| Replay | Yes, within retention | No (except streams) |
| Ordering | Within a partition | Within a queue, single consumer |
| Throughput | Very high (hundreds of thousands+/s) | Moderately high, low latency |
| Routing | Simple, by topic/key | Flexible: exchanges, routing keys |
| Fits | Event streaming, CDC, many independent consumers | Task queues, RPC, complex routing |

## 2. How do you break the deadlock?

1. **Agree on criteria and weights** before naming any technology.
2. **Score** each option against the criteria.
3. Where it's still disputed, **run a spike and measure**.
4. Write an **ADR** with **objective signals** for revisiting.
5. Once decided, **disagree and commit**.

Ask about **real operating cost** too: which cluster has the team run in production, is a managed service available.

## 3. What do you check when reviewing a queue design?

- **Order**: is ordering needed, by which key; is the partition key right?
- **Duplication**: at-least-once, so consumers must be **idempotent** (dedup key, upsert).
- **Relationship**: dependent messages (create before update) arriving out of order?
- **Direction**: who owns the topic, any event loops?
- **Consistency**: are the DB write and the message send atomic (**outbox**)?
- **Operations**: retries with backoff, a DLQ and a process for it, alerts on consumer lag, schema evolution.

## Summary

- Debate requirements, not technologies.
- Weighted criteria, scoring, a spike if needed.
- An ADR with revisit conditions; disagree and commit.
- Queue checklist: order, duplicates, relationships, direction, consistency, operations.

## Follow-up questions

- **Can we use both?** Yes, but every extra system adds on-call load and knowledge to maintain.
- **Who decides on a tie?** The decision owner (tech lead/architect), based on the agreed criteria.
- **Trap:** "Kafka is always better because it's faster." For task queues needing routing and per-message acks, RabbitMQ is often simpler.

::::deep[A sample scoring table]
Example, an order-processing system: ordering by `order_id` (weight 3), replay to rebuild read models (3), complex routing (1), 5K msg/s throughput (2), team already runs it (2). Kafka wins on keyed ordering and replay; RabbitMQ wins on routing. Multiply by weights for a total, and write in the ADR: "revisit if we need routing across more than 10 event types or the team has nobody to operate Kafka".
::::

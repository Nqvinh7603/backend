---
title: "A producer adds, removes or renames a field in a Kafka message. How do you avoid breaking consumers that are already running?"
level: senior
access: max
order: 550
subtopic: reliable-processing
tier: extended
tags: [kafka, schema-registry, avro, compatibility]
posts: [spring-kafka-spring-amqp-thuc-chien]
related: [kafka-poison-pill-retry-dlq, kafka-dual-write-outbox, sync-vs-async-service-communication, contract-testing-vs-e2e-tests]
quiz:
  question: "A topic uses Schema Registry in BACKWARD mode. You add a `discount` field to the Avro schema. Which change is accepted, and what deploys first?"
  options:
    - "Add a required field with no default, deploy the producer first"
    - "Add a field with a default, upgrade consumers first, then the producer"
    - "Add it any way you like, because Avro always ignores unknown fields"
    - "Create a new topic every time the schema gains a field"
  answer: 1
  why: "BACKWARD means the new schema can read old data: the new field needs a default to fill in for old messages. Consumers upgraded first can read both old and new messages."
  wrong:
    - "The Registry rejects this schema: with no default, the new schema cannot read old messages."
    - "Avro can skip extra fields, but a field missing from old messages needs a default. The Registry also blocks incompatible changes."
    - "Adding a field with a default is a compatible change, so the same topic works. A new topic is only for breaking changes."
---

## Short answer

Old messages stay in the topic and services deploy at different times, so schemas must stay **compatible**. A **Schema Registry** rejects breaking changes **at write time**.

| Mode | Guarantee | Deploy first |
|---|---|---|
| `BACKWARD` (default) | new schema reads old data | consumers |
| `FORWARD` | old schema reads new data | producers |
| `FULL` | both directions | either side |

**3 points to say:**

1. Only add fields with defaults; a rename is a delete plus an add.
2. The mode decides whether consumers or producers upgrade first.
3. A truly breaking change moves to a `v2` topic.

## 1. Which changes are safe?

Like reprinting a paper form: add an "optional" box and people holding the old form can still hand it in; rename a box and the clerk can't find it.

| Change | Result |
|---|---|
| Add a field with a default | safe |
| Remove a field that has a default | safe |
| Rename a field | breaking (delete + add) |
| Change `int` to `string` | breaking |

## 2. How does the Schema Registry stop it?

- The producer registers the schema; the registry checks it under the mode and rejects a mismatch.
- A message carries only a **schema id**; the consumer looks up the exact writer schema.
- Check compatibility in CI, not in prod.

## 3. What if you must make a breaking change?

- Create `orders.v2` and have the producer write to both topics.
- Move consumers to `v2` gradually; retire the old topic once nobody reads it.

## Follow-up questions

- **Plain JSON, no registry?** Consumers ignore unknown fields, new fields are always optional, add contract tests.
- **`BACKWARD` vs `BACKWARD_TRANSITIVE`?** `TRANSITIVE` compares with every older version, not just the previous one; needed when the topic keeps data long.
- **Trap:** "Renaming a field is just a refactor." For consumers the old field disappears; see [poison pills and DLQs](https://steelreed.com/en/interview/messaging-kafka/kafka-poison-pill-retry-dlq/).

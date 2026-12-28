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

Old messages stay in the topic and services deploy at different times, so old and new schemas must stay compatible. A Schema Registry rejects a breaking change when the producer registers it.

| Mode | Guarantee | Deploy first |
|---|---|---|
| `BACKWARD` (default) | new schema reads old data | consumers |
| `FORWARD` | old schema reads new data | producers |
| `FULL` | both directions | either side |

**3 points to say:**

1. Only add fields with defaults; a rename is a delete plus an add.
2. The mode decides whether consumers or producers upgrade first.
3. A truly breaking change moves to a `v2` topic.

## 1. Renaming `amount` deletes one field and adds another

The producer renames the `amount` field of `OrderCreated` to `total` and deploys while consumers still use the old schema. Avro matches fields by name, so those consumers can't find `amount`. If it has a default, they get that default and compute the wrong total; if it doesn't, decoding fails.

Adding a field with a default is safe: when an old message lacks `discount`, the new consumer fills in the default. Removing a field that had a default is safe too. Changing `int` to `string` breaks.

## 2. The Schema Registry compares the new schema with the previous one

The producer registers its schema before sending. The registry compares it with the previous version under the configured mode, and on a mismatch it returns an error and the message is never written. Run the same check in CI.

Each message carries only a schema id. The consumer uses that id to fetch the exact writer schema.

## 3. A breaking change needs an `orders.v2` topic

Have the producer write to both topics during the move while consumers switch to `v2` one by one. Once nobody reads the old topic, retire it.

## Follow-up questions

- **Plain JSON, no registry?** Consumers ignore unknown fields, new fields are always optional, add contract tests.
- **`BACKWARD` vs `BACKWARD_TRANSITIVE`?** `TRANSITIVE` compares with every older version, while `BACKWARD` checks only the previous one. You need it when the topic keeps data for a long time.
- **Trap:** Treat a rename as an internal refactor and consumers keep failing to decode the same message; see [poison pills and DLQs](https://steelreed.com/en/interview/messaging-kafka/kafka-poison-pill-retry-dlq/).

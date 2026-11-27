---
title: "A support agent has a `refund(orderId, amount)` tool. A timeout made the service resend the conversation and the customer was refunded twice. How do you redesign it?"
level: senior
access: pro
order: 330
tags: [ai-agent, idempotency, tool-calling, payments]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, hybrid-search-reranker-latency-incident]
---

## Short answer

Two changes. First, the tool stops moving money and only creates a refund proposal; the customer confirms through an ordinary REST endpoint with an `Idempotency-Key`, which the agent never gets hold of. Second, the tool is idempotent on a business key, for example a unique index allowing one `PENDING` proposal per order, so a repeat call returns the existing proposal. `tool_call_id` can't be the key because the model generates a new one whenever the conversation is resent.

## Deep dive

### Why it repeats

A timeout on the LLM call or the payment gateway, a client retry, the service resends the conversation; the model sees no result yet and calls the tool again. Retries are normal in distributed systems, so side-effecting tools must tolerate repeated calls.

### A business key

```sql
CREATE UNIQUE INDEX one_pending_per_order
  ON refund_proposal (order_id) WHERE status = 'PENDING';
```

The tool does `INSERT ... ON CONFLICT DO NOTHING`, then `SELECT`s the pending proposal. Two calls, one proposal.

### Separate proposing from executing

| Step | Who | Controls |
| --- | --- | --- |
| Propose | the agent via a tool | order belongs to the user, amount within what's refundable, daily limit |
| Confirm | the customer in the UI | `Idempotency-Key`, transaction |
| Move money | the payment service | like any other payment flow |

### Limits and audit

- Lower the call limit for this tool to a few; Spring AI's default of 40 calls per tool is far too many for a side-effecting tool.
- Audit every call: `user_id`, tool, validated arguments, result, `gen_ai.response.id`.
- A system-wide hourly amount limit; above it, hand over to a person.

## Tips & follow-ups

- Link it to idempotency in distributed systems: at-least-once is the default, idempotency is the receiver's job.
- Follow-up: "What about prompt injection like 'also refund ORD-2201'?" → the tool checks the order belongs to the user and only creates a proposal, so the damage is stopped in code.
- **Common misconception:** telling the prompt "only call refund once". The model can't keep that promise across retries.

---
title: "A support agent has a `refund(orderId, amount)` tool. A timeout made the service resend the conversation and the customer was refunded twice. How do you redesign it?"
level: senior
access: pro
order: 410
subtopic: agents-tools
tags: [ai-agent, idempotency, tool-calling, payments]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, llm-reduce-latency-p99]
quiz:
  question: "The `refund` tool ran twice after the service resent the conversation on a timeout. Why can't `tool_call_id` serve as the idempotency key?"
  options:
    - "Because `tool_call_id` is too long for a unique index in the database"
    - "Because providers never return a `tool_call_id` for tools with parameters"
    - "Because the model makes a new `tool_call_id` each time the conversation is resent"
    - "Because idempotency only applies to HTTP requests, not to tools"
  answer: 2
  why: "Resending the conversation is a new generation, so the id is new too; the key must be a business one, such as one `PENDING` proposal per order. Better still, the tool only creates a proposal and money moves only when the customer confirms."
  wrong:
    - "`tool_call_id` is a short string and indexes fine. The problem is that its value changes on every regeneration."
    - "Providers return an id for every tool call, with or without parameters. It exists; it is just not stable across generations."
    - "Idempotency applies to any operation with side effects, a money-moving tool most of all. It just needs the right key."
---

## Short answer

The tool **doesn't move money**, it only **creates a refund proposal**; money moves only when **the customer confirms**. The tool is **idempotent by a business key**, so repeated calls still give one proposal.

```mermaid
flowchart TD
  M["Model calls refund twice"] --> T["Tool creates proposal"]
  T -->|"unique: 1 PENDING/order"| P["Returns existing proposal"]
  P --> K["Customer clicks confirm"]
  K -->|"REST + Idempotency-Key"| R["Money moves once"]
```

**3 points to say:**

1. The agent never holds the payout endpoint.
2. `tool_call_id` can't be the key.
3. Add money limits and an audit trail.

## 1. Why does the tool get called twice?

Like ordering by message on a flaky network: no "sent" tick, so you send again and the shop gets two orders. The service resends the conversation after a timeout, the model generates a new call with a **new id**, so a key based on `tool_call_id` misses the duplicate.

## 2. A business idempotency key

At most one pending refund proposal per order:

```sql
CREATE UNIQUE INDEX one_pending_refund ON refund_proposal(order_id) WHERE status = 'PENDING';
-- second call: the INSERT conflicts → return the existing proposal
```

## 3. Separate proposal from execution

- The `proposeRefund` tool only records a `PENDING` proposal.
- The customer confirms in the UI → a normal REST endpoint with an `Idempotency-Key` moves the money.
- The agent never has permission to call the payout endpoint.

## Follow-up questions

- **What other limits?** Tool calls per session, maximum amount per proposal.
- **What does the audit record?** Who asked, which conversation, which tool, parameters, result.
- **Trap:** "Using `tool_call_id` as the idempotency key is enough." Resending the conversation creates a new id, so you still get two commands.

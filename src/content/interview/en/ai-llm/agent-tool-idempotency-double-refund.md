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

The tool only creates a refund proposal, and money moves when the customer confirms. Each order has at most one pending proposal, so repeated calls from the model add nothing.

```mermaid
flowchart TD
  M["Model calls refund twice"] --> T["Tool creates proposal"]
  T -->|"unique: 1 PENDING/order"| P["Returns existing proposal"]
  P --> K["Customer clicks confirm"]
  K -->|"REST + Idempotency-Key"| R["Money moves once"]
```

**3 points to say:**

1. The agent has no access to the payout endpoint.
2. `tool_call_id` can't be the key.
3. Add money limits and an audit trail.

## 1. Why `tool_call_id` can't prevent duplicate refunds

On the first pass the model calls `refund`, the tool runs and the money leaves. Then the call that writes the reply times out, and the service resends the conversation from the start. Nothing in that conversation says a refund happened, so the model calls `refund` again.

The log shows two different `tool_call_id` values, because each generation makes new ones. A duplicate check built on that id sees two separate jobs.

## 2. Prevent duplicates with a unique index per order

What stays the same across both passes is the order number. Put the rule in the database:

```sql
CREATE UNIQUE INDEX one_pending_refund ON refund_proposal(order_id) WHERE status = 'PENDING';
-- second call: the INSERT conflicts → return the existing proposal
```

Even if two calls arrive at the same moment, the index lets only one `PENDING` row in.

## 3. The tool proposes, the customer confirms the refund

Turn the tool into `proposeRefund`, which only records a proposal. The UI shows the amount, the customer confirms, and the browser calls a normal REST endpoint with an `Idempotency-Key`. A double click still pays once. The agent's token can't call that endpoint.

The price is one more click for the customer. For money, that is worth it.

## Follow-up questions

- **What else do you limit?** Tool calls per session and the maximum amount per proposal.
- **What goes in the audit log?** Who asked, which conversation, which tool, the parameters and the result.
- **Trap:** Adding the unique index and skipping the check at payout. Once the first proposal is done it is no longer `PENDING`, so the model can create a second one. The endpoint must compare the total refunded with the order amount.

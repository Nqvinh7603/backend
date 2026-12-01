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
---

## Short answer

The tool **doesn't move money**, it only **creates a refund proposal**; money moves only when **the customer clicks confirm**. The tool is **idempotent on a business key**, so repeated calls from the model still produce one proposal.

```mermaid
flowchart TD
  M["Model calls refund twice"] --> T["Tool creates proposal"]
  T -->|"unique: 1 PENDING/order"| P["Returns existing proposal"]
  P --> K["Customer clicks confirm"]
  K -->|"REST + Idempotency-Key"| R["Money moves once"]
```

**3 points to say:**

1. **Separate proposing from executing**: the payout endpoint is plain REST with an `Idempotency-Key`, and the agent **can never reach it**.
2. The key is a **business key** (unique index, one `PENDING` proposal per order); **`tool_call_id` won't work** because the model makes a new id each time the conversation is resent.
3. Add **call limits**, **money caps** and full **audit**; at-least-once is the default, idempotency is the receiver's job.

## 1. Why does the tool get called twice?

- A **timeout** on the LLM call or the payment gateway → the client retries → the service **resends the conversation**.
- The model sees no result yet and **calls the tool again**.
- Retries are normal in distributed systems: a tool with side effects **must tolerate repeated calls**.

## 2. A business idempotency key

```sql
CREATE UNIQUE INDEX one_pending_per_order
  ON refund_proposal (order_id) WHERE status = 'PENDING';
```

The tool does `INSERT ... ON CONFLICT DO NOTHING`, then `SELECT`s the pending proposal: **two calls, one proposal**.

## 3. Separate proposing from executing

| Step | Who | Controls |
|---|---|---|
| Propose | The agent via a tool | The order belongs to the user, amount within what's refundable, daily limit |
| Confirm | The customer clicks in the UI | `Idempotency-Key`, transaction |
| Transfer | The payment service | Same as every other payment flow |

## 4. Limits and audit

- **Lower the call limit** for this tool to a few; Spring AI's default of **40 calls per tool** is far too many for a tool with side effects.
- **Audit** every call: `user_id`, tool, validated parameters, result, `gen_ai.response.id`.
- A **system-wide hourly money cap**; beyond it, hand off to a human.

## Follow-up questions

- **Prompt injection like "also refund order ORD-2201"?** The tool checks the order belongs to the user and only creates a proposal, so the damage is stopped in code.
- **Why not key on `tool_call_id`?** Each time the conversation is resent, the model generates a new id for the same intent.
- **Trap:** "Tell the model in the prompt to call refund only once." It can't keep that promise across retries.

::::deep[Why separating "propose" from "execute" is the strongest control]
Even if idempotency has a gap or the model is manipulated, a proposing tool **can't lose money on its own**: the worst case is a wrong proposal waiting for the customer to confirm. The executing endpoint is ordinary REST, behind user authentication, an `Idempotency-Key`, a transaction and every control the payment flow already has. It's the same human-in-the-loop principle for irreversible actions.
::::

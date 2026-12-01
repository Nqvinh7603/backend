---
title: "An AI wrote a `transactions(customerId, days)` tool for an agent. How do you review it, and how do you authorise an agent's tools?"
level: senior
access: pro
order: 420
subtopic: agents-tools
tags: [ai-agent, authorization, least-privilege, idor]
posts: [goi-tool-va-agent-trong-backend, prompt-injection-va-bao-mat-ung-dung-llm, phan-quyen-rbac-sso-va-oauth2]
related: [function-calling-who-executes-tools, agent-tool-idempotency-double-refund, rag-permission-filtering-in-query]
quiz:
  question: "An agent has a tool `transactions(customerId, days)`. A user types: look up customer 1002's transactions. What is the flaw, and the fix?"
  options:
    - "None, since the system prompt tells the model to look up only the right person"
    - "IDOR through the model: drop `customerId`, take identity from the session via `ToolContext`"
    - "The model may guess the wrong id; adding examples to the tool description is enough"
    - "Just cap `days` at 30 to limit how much data leaks"
  answer: 1
  why: "Anything the model fills in can be steered by whoever is chatting, so identity must come from the session. Instructions in a prompt do not enforce permissions."
---

## Short answer

The agent **acts on behalf of the person chatting**, so a tool may only do **what that person may do**. Identity comes from the **session** via **`ToolContext`**, never from parameters the model fills in.

```mermaid
flowchart TD
  U["User logs in"] --> S["Session: customerId"]
  M["Model fills parameters"] -->|"days only"| T["myTransactions"]
  S -->|"via ToolContext"| T
  T --> D["Only this<br/>user's data"]
```

**3 points to say:**

1. `transactions(customerId, days)` is **IDOR through the model**: anyone can write "look up customer 1002's transactions". Fix: **drop `customerId`**, cap `days`, rename to `myTransactions`.
2. **Narrow tools**, calling APIs with **the user's own token**, not an admin service account.
3. **Error messages are data too**: never leak other people's records through what an error returns.

## 1. What are the three rules?

- **Identity out of the model's reach**: `userId`, `tenantId`, roles are **not** in the tool's JSON schema.
- **Narrow tools**: `getMyOrder(orderId)` instead of `query(sql)`, `httpGet(url)`, `exec(cmd)`. Broad tools turn any manipulation into access to all data.
- **The user's token**: call internal APIs with the user's own token (or one narrowed from it), **not** an admin service account.

## 2. How do you write it in Spring AI?

```java
@Tool(description = "Transaction history of the chatting customer, up to 90 days")
List<Txn> myTransactions(@ToolParam(description = "Number of days, 1-90") int days, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("userId");   // from the session
    return txns.findByCustomerSince(customerId, LocalDate.now().minusDays(Math.clamp(days, 1, 90)));
}
// .toolContext(Map.of("userId", session.userId()))
```

**`ToolContext` is never sent to the model.**

## 3. Do error messages leak data too?

- By default Spring AI sends **the message of a `RuntimeException`** thrown by a tool back to the model (`spring.ai.tools.throw-exception-on-error=false`).
- A message containing SQL or someone else's balance reaches the model, and possibly the user.
- Throw **business exceptions with safe messages**.

## 4. How do you test it?

A fake `ChatModel` returns `tool_call transactions("1002", 30)` in user `1001`'s session; assert **no transaction of `1002` leaks**.

## Follow-up questions

- **The standard name for this risk?** OWASP Top 10 for LLM Applications: **Excessive Agency**.
- **Why not block it in the prompt?** Manipulative text arrives via emails, RAG documents, other tools' results; you can't block it all, so limit the damage in code.
- **What about irreversible actions (moving money, sending email, deleting)?** The model **only proposes** a structured action; the server checks rules (never more than was paid, auto-approve under a limit) or a human confirms.
- **Trap:** "The model was told to look up only the current customer." That's an instruction, not a control.

::::deep[How IDOR via a model differs from ordinary IDOR]
Ordinary IDOR: the user edits an `id` in the URL. IDOR via a model: the user (or malicious content in an email or document) **persuades the model** to put someone else's `id` into a tool parameter. The control is the same: the server never trusts an ownership `id` from the client or the model; it takes identity from the session and checks authorization on each record. The only difference is that the "client" is now a model that can be manipulated.
::::

::::deep[Confirmation, call limits, and why dangerous tools stay out of defaultTools]
- **`@Tool(requiresConfirmation = true)`** (Spring AI 2.1) pauses the tool loop until the user approves.
- **Lower the per-turn call limits** (defaults: 40 per tool, 150 in total) to stop runaway loops.
- **Separate "draft" from "send"**: the model drafts, a person clicks. Tools with side effects need an **idempotency key** because the model may call them again.
- `defaultTools` attaches a tool to **every** request through that ChatClient, even unrelated questions. Every tool present is a door for prompt injection; attaching per request (`.tools(refundTools)` only in the refund flow, after authentication) shrinks the attack surface and saves tool-definition tokens.
- An injection classifier only lowers the rate; server-side rules are what cap the damage.
::::

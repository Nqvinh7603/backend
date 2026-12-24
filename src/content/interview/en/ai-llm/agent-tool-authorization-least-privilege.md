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
  wrong:
    - "A prompt is advice, not access control; a well-phrased chat message still gets the model to fill in someone else's id."
    - "The model fills in id 1002 exactly as asked. The flaw is that nobody checks whether the chatting user may see that customer."
    - "Fewer days leak less, but it is still another person's transactions. The flaw is the missing permission check."
---

## Short answer

An agent **acts for the person chatting**, so a tool may only do **what that person may do**. Identity comes from **the session**, never from **parameters the model fills in**.

```mermaid
flowchart TD
  U["User logs in"] --> S["Session: customerId"]
  M["Model fills parameters"] -->|"days only"| T["myTransactions"]
  S -->|"via ToolContext"| T
  T --> D["Only this<br/>user's data"]
```

**3 points to say:**

1. Remove the `customerId` parameter from the tool.
2. Call APIs with the user's own token.
3. Instructions in the prompt are not access control.

## 1. Where's the hole?

Like a bank assistant who hears "show me my neighbour's account" and does it. The tool `transactions(customerId, days)` lets the model fill in `customerId`, and anyone can type a chat message: that's IDOR through the model.

## 2. How do you rewrite the tool?

```java
@Tool(description = "Recent transactions of the signed-in user only")
List<Tx> myTransactions(int days, ToolContext ctx) {
    long userId = (long) ctx.getContext().get("userId");   // from the session, not the model
    return txService.recent(userId, Math.min(days, 90));
}
```

## 3. Can error messages leak data?

Yes. "Transaction 5 of customer John Smith not found" already leaks a name. Errors returned to the model should be generic, with details in the logs.

## Follow-up questions

- **How do you test it?** A case where user A asks for B's data, expecting a refusal.
- **Can the agent use an admin service account?** No; tools should call APIs with the user's permissions.
- **Trap:** "Writing 'only return the current user's data' in the prompt is enough." Prompts don't enforce access; check in code.

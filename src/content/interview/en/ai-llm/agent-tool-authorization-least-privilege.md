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

An agent works for the person chatting, so its tools may only do what that person is allowed to do. Take identity from the session and never let the model fill it in.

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
3. A line in the prompt stops nobody.

## 1. IDOR when the model fills in `customerId`

Customer 1001 types "show customer 1002's transactions", and the model fills in `transactions(customerId=1002, days=30)`. The tool does what it was called to do, and customer 1001 reads someone else's statement. This is ordinary IDOR, except that the id travels through the model.

When you review a tool an AI wrote, go through the parameters one at a time and ask: if the person chatting changes this value, can they reach someone else's data? With `customerId` they can.

## 2. Take the user id from the session via `ToolContext`

```java
@Tool(description = "Recent transactions of the signed-in user only")
List<Tx> myTransactions(int days, ToolContext ctx) {
    long userId = (long) ctx.getContext().get("userId");   // from the session, not the model
    return txService.recent(userId, Math.min(days, 90));
}
```

The backend puts `userId` into `ToolContext` after it has authenticated the session. The model never sees the value and can't change it. It still fills in `days`, so the code caps that at 90.

If the tool calls another service, forward the user's token so that service checks permissions again.

## 3. Tool error messages can leak customer data

"Transaction 5 of customer John Smith not found" has already named someone, and the model may repeat it to whoever is chatting. Give the model something general like "transaction not found" and put the details in the log.

## Follow-up questions

- **How do you test this?** Sign in as A, ask about B, and require that no row of B's comes back.
- **Can the agent have an admin service account?** Better not. One well-phrased message and the user is working with admin rights.
- **Trap:** Writing "only return the current user's data" in the system prompt and moving on. A user can talk the model out of that line, but `WHERE user_id = ?` always applies.

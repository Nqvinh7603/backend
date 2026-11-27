---
title: "An AI wrote a `transactions(customerId, days)` tool for an agent. How do you review it, and how do you authorise an agent's tools?"
level: senior
access: pro
order: 340
tags: [ai-agent, authorization, least-privilege, idor]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-idempotency-double-refund, rag-permission-filtering-in-query, llm-tool-calling-least-privilege]
---

## Short answer

The agent acts for the user in the chat, so a tool may only do what that person may do. Identity comes from the session through `ToolContext`, never from arguments the model fills in. The `transactions(customerId, days)` tool is an IDOR through the model: anyone can write "show transactions for customer 1002"; fix it by dropping `customerId`, taking it from `ToolContext`, bounding `days` and renaming it `myTransactions`.

## Deep dive

### Three rules

- **Identity out of the model's reach**: `userId`, `tenantId` and roles aren't in the tool's JSON schema.
- **Narrow tools**: `getMyOrder(orderId)` instead of `query(sql)`, `httpGet(url)` or `exec(cmd)`. A broad tool turns every steering bug into access to all data.
- **The user's token**: the agent calls internal APIs with the user's own token or one narrowed from it, not an admin service account.

### In Spring AI

```java
@Tool(description = "Transaction history of the customer in this chat, at most 90 days")
List<Txn> myTransactions(@ToolParam(description = "Number of days, 1-90") int days, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("userId");   // from the session
    return txns.findByCustomerSince(customerId, LocalDate.now().minusDays(Math.clamp(days, 1, 90)));
}
// .toolContext(Map.of("userId", session.userId()))
```

`ToolContext` isn't sent to the model.

### Errors are leaked data too

By default Spring AI sends the message of a `RuntimeException` thrown by a tool back to the model (`spring.ai.tools.throw-exception-on-error=false`). A message containing SQL or another customer's balance reaches the model and may reach the user. Throw business exceptions with safe messages.

### Test

A fake `ChatModel` returns `tool_call transactions("1002", 30)` in a session for user `1001`; assert no transaction of `1002` comes out.

## Tips & follow-ups

- Name it: the OWASP Top 10 for LLM Applications has an Excessive Agency entry.
- Steering text arrives through emails, RAG documents and other tool results; you can't block it all in the prompt, so limit the damage in code.
- **Common misconception:** "the model was told to only look up the current customer". That's an instruction, not a control.

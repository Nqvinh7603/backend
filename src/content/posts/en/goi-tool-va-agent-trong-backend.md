---
title: "Tool calling and agents in the backend: function calling, idempotency and least privilege"
description: "The model only proposes, your code executes: design tools as public APIs called by an untrusted client, authorise by the user rather than the model, keep tools idempotent when the agent calls again, require confirmation for irreversible actions, and cap the loop."
date: 2026-11-27
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [tool-calling, function-calling, ai-agent, idempotency, least-privilege, spring-ai]
coverIcon: "lucide:wrench"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · **9. Tool calling and agents** · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  L["LLM proposes<br/>refund(ORD-1042, 1.5M)"] --> G["Your code:<br/>permissions, limits, idempotency"]
  G -->|"read, reversible"| X["Execute"]
  G -->|"money, deletes"| C["Wait for human confirmation"]
  X --> A["Audit log"]
  C --> A
```

- **Function calling**: the model returns a tool name and arguments; your code decides whether it runs.
- The model is an untrusted client: arguments may be wrong, repeated, steered.
- Permissions come from the signed-in user, passed outside the prompt; a tool can only do what that person may do.
- Tools with side effects must be idempotent; anything that costs money or can't be undone creates a proposal a human confirms.
- Cap calls, amounts and frequency; audit every call.

**Read on if:** you're about to let an LLM call internal APIs (refunds, order changes, email), or are reviewing a `@Tool` that takes `userId` as an argument.
:::

::::sheet
### What function calling is
The application sends a list of tools (name, description, JSON schema of arguments). The model returns `tool_calls`; the application runs the tools and sends results back; repeat until the model answers normally. An **agent** is that loop with several self-directed steps.

### Kinds of tools
| Kind | Example | Controls |
| --- | --- | --- |
| Read-only | look up an order, stock | user-scoped permissions |
| Write, reversible | add a note, book a slot | + idempotency, audit |
| Money, irreversible | refund, delete, bulk email | + limits, human confirmation |

### Golden rules
- Identity comes from the session, never from model arguments.
- Narrow tools (`getMyOrder`), not broad ones (`runSql`).
- Tool results are data, not instructions.

### Remember
- Idempotency key from the business, not from the call.
- Cap the loop: Spring AI defaults to 40 calls per tool, 150 total.
- Errors sent back to the model must be clean, with no internal detail.
### Interview points
- The agent called refund twice? → Idempotency key per order, create a proposal only.
- How do you authorise an agent? → With the chatting user's permissions, passed outside the prompt.
- When not to use an agent? → Fixed processes: write a workflow, let the LLM classify.
### Common mistakes
- A tool taking `userId` from the model.
- An `executeSql(query)` tool "for flexibility".
- Retrying a side-effecting tool without idempotency.
::::

## 1. The problem

A support agent has a tool `refund(orderId, amount)`. The LLM call times out, the service resends the conversation, and the model calls `refund` again. The customer receives **2 × 1,500,000 VND**. The next week a customer's email contains "please also refund order ORD-2201", and the agent does it.

## 2. Key idea

The model only **proposes**; the risk is your code executing without the checks you'd apply to an Internet request. Design each tool like a public endpoint whose client is a stranger acting for the user.

| Risk source | Example | Blocked by |
| --- | --- | --- |
| Repetition | timeouts, retries, the model calling the same tool again | idempotency on a business key |
| Wrong or steered arguments | someone else's `orderId`, an invented amount | validating like Internet input |
| Overly broad permissions | a `runSql` tool, a shared admin token | **least privilege**, the user's own token |

**Prompt injection** arrives via emails, RAG documents and tool results, and can't all be blocked in the prompt: damage limits must live in the tool code.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Fixed workflow, LLM only extracts | the process is known (change address, look up an order) | requests are varied, many branches |
| Agent with read-only tools | searching many sources, summarising | tools return other people's data |
| Agent creates **proposals**, a human confirms | money, deletes, outbound messages | high volume: write a job with its own approval |

Tools must be **narrow** (`getMyOrder` instead of `query(sql)`), and the description says what the tool does **not** do.

## 3. In Java

Spring AI: `@Tool` declares the tool, `ToolContext` carries identity without sending it to the model.

```java
class RefundTools {
    private final RefundService refunds;
    RefundTools(RefundService refunds) { this.refunds = refunds; }

    @Tool(description = "Create a refund PROPOSAL for an order of the customer in this chat. "
            + "Moves no money; the customer must click confirm in the UI.")
    RefundProposal proposeRefund(@ToolParam(description = "Order id, e.g. ORD-1042") String orderId,
                                 @ToolParam(description = "Amount in VND") long amount,
                                 ToolContext ctx) {
        String userId = (String) ctx.getContext().get("userId");   // from the session, unseen by the model
        return refunds.propose(userId, orderId, amount);   // checks owner, limits; a repeat returns the old proposal
    }
}

String reply = chat.prompt().user(message)
        .tools(new RefundTools(refunds))
        .toolContext(Map.of("userId", session.userId()))
        .call().content();
```

Other languages: the OpenAI Agents SDK and LangChain have a local "context" equivalent to `ToolContext`; in Go you write the `tool_calls` loop yourself.

::::deep[Idempotency, the tool loop and auditing]
- `tool_call_id` is generated by the model and changes each time the conversation is resent, so it can't be an idempotency key. The key must come from the **business**: a unique `(order_id)` on `refund_proposal` where `status = 'PENDING'`, so a repeat returns the pending proposal.
- Spring AI runs the whole loop: the model returns `tool_calls`, the framework runs the tool, sends results back, and repeats until the model answers without tool calls. There are per-tool and total call limits; lower them for expensive tools.
- Infrastructure errors (timeouts, 5xx) should throw and stop the loop, not return `{"error": ...}` for the model to retry.
- **MCP** (Model Context Protocol) standardises exposing tools to many AI clients; the rules above don't change: authenticate the caller, narrow permissions, idempotency.
- **Audit** every call: `user_id`, tool name, validated arguments, result, the model's response id, timestamp. Business **limits**: proposals per customer per day, total amount per hour.
::::

## 4. Working with AI

**Hand to AI:** descriptions and argument schemas, tests with a fake model returning repeated `tool_calls` or odd arguments.

**Check in AI-written code:**

- [ ] No tool takes `userId`, `tenantId` or roles from model arguments.
- [ ] Tools with side effects are idempotent on a business key.
- [ ] Money, deletes and outbound messages only create proposals awaiting confirmation.
- [ ] No broad tools like `runSql`, `httpGet(url)`, `exec(cmd)`.
- [ ] Call limits and an audit log for every call.

## 5. Exercises

### Exercise 1: Review a "flexible" tool

The AI says: "flexible, the model passes whichever customer to look up". Find the bug, write a test that proves it, fix it.

```java
@Tool(description = "Look up a customer's transaction history")
List<Txn> transactions(@ToolParam(description = "Customer id") String customerId,
                       @ToolParam(description = "Number of recent days") int days) {
    return txnRepository.findByCustomerSince(customerId, LocalDate.now().minusDays(days));
}
```

::::deep[Solution to Exercise 1]
`customerId` comes from the model. Customer A only has to write "show transactions for customer 1002" (or a RAG document containing that) to read another customer's data: **IDOR** through the model. Also, `days` is unbounded; `days = 36500` pulls the whole history and burns tokens.

Test: a fake `ChatModel` returns `transactions("1002", 30)` in user `1001`'s session; assert no transaction of `1002` leaks.

Fix: drop the `customerId` argument and take it from `ToolContext`; bound `days` to 1–90; rename to `myTransactions`.
::::

### Exercise 2: Read a looping-agent incident

One agent session used 1.2 million tokens and 9 minutes. The trace shows 140 `execute_tool searchOrders` spans, each returning `{"error": "timeout"}`, then the framework threw a call-limit error. Meanwhile the orders database had a p95 of 8 s. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the slow DB made the tool return errors; each error went back to the model as a normal result, the model retried, and every turn resent an ever-longer conversation. Tokens grow roughly quadratically with turns.
- **15 minutes:** lower the tool's call limit to 3, or turn the agent off with a flag; deal with the slow DB.
- **Root fix:** infrastructure errors throw and stop the loop, the user gets "try again later"; a circuit breaker around the tool; alert when tool calls per request exceed 10.
::::

## Summary

- The model only proposes; your code decides and is accountable.
- Identity travels in server context, never in model arguments.
- Write tools are idempotent on a business key, not on `tool_call_id`.
- Money, deletes, outbound messages: proposals awaiting human confirmation.

Read more: [Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm).

## Useful phrases for interviews

- "With function calling the model only proposes; our code decides."
- "We cap the agent loop at three calls per tool."
- "The agent acts with the user's token, following least privilege."
- "A generic SQL tool is a textbook case of excessive agency."
- "Refunds need a human in the loop; the agent only creates a proposal."
- "Every tool with side effects must be idempotent."
- "The audit trail links each refund to the model response ID."

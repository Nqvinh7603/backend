---
title: "How do you estimate the cost of a feature that uses an LLM?"
level: mid
access: free
order: 140
subtopic: basics
tags: [llm, token, cost, estimation]
posts: [chi-phi-va-do-tre-llm-api, uoc-luong-back-of-the-envelope]
related: [prompt-caching-prefix-cache-miss, llm-reduce-latency-p99]
quiz:
  question: "You are estimating the cost of a chat feature that calls tools. Which method is right?"
  options:
    - "Per completed task: every tool round and retry, each resending the whole context"
    - "Count the question's characters, divide by 4 for tokens, multiply by price"
    - "Count input tokens only, since output tokens are much cheaper than input"
    - "Count one call per question, since tools cost no tokens"
  answer: 0
  why: "Each tool round resends the whole context, and output tokens cost 4–8× more than input, so cost is per completed task using real token counts from `usage`. Estimating from characters is wrong, especially for Vietnamese."
---

## Short answer

**Cost = input tokens × input price + output tokens × output price**, times the number of tasks per day. Count per **completed task**, including retries and tool-call rounds.

```mermaid
flowchart TD
  A["Input tokens × input price"] --> S["Cost per call"]
  B["Output tokens × output price"] --> S
  S -->|"× tool rounds, retries"| T["Cost per task"]
  T -->|"× tasks per day"| D["Cost per day"]
```

**3 points to say:**

1. Measure real tokens with the **`usage`** field or a **token-counting API**, not by characters; Vietnamese text and a tokenizer change shift the count.
2. **Every tool round resends the whole context**; **output tokens cost 4–8×** more than input tokens.
3. Cut in this order: **prompt caching → batch → fewer input/output tokens**, and only then **a smaller model**, with quality measured.

## 1. A sample calculation?

```text
a chatbot sending 20,000 tokens of documents × 50,000 questions/day
= 10⁹ input tokens/day
× 3 USD / 1 million tokens (assumed price)
= 3,000 USD/day, input alone
```

## 2. What counts as input tokens?

- **The system prompt**, **tool definitions**.
- **RAG documents**.
- **Conversation history**: grows with every turn.
- **The user's question**.

**Every tool round resends the whole context**, so a 5-round task costs nearly 5× the input tokens.

## 3. What gets overlooked?

- **Output tokens cost several times more** than input (**4–8×** at the major providers, November 2026) and drive latency.
- **Vietnamese** usually takes more tokens than English for the same content.
- **Switching models may switch tokenizers**: same prompt, different token count.
- **Retries and failed outputs** mean re-calls: include them in cost per task.

## 4. In what order do you cut costs?

1. **Prompt caching** for the stable prefix.
2. **Batching** for non-urgent work.
3. **Fewer input and output tokens**: fewer RAG chunks, summarised history, output limits.
4. Only then **switch to a smaller model**, with quality measured.

## Follow-up questions

- **Stopping one user from burning the bill?** Token quotas per user or tenant, checked before the call (Redis `INCRBY` per day).
- **Where do prices live?** In configuration, since price lists change every few months.
- **Trap:** "Estimate tokens as characters divided by 4." That's roughly right only for English; Vietnamese and source code differ a lot, so measure.

::::deep[Why conversation history makes costs grow fast]
Turn n resends all n−1 previous turns. If each turn adds ~500 tokens, a 30-turn session sends 500 × (1 + 2 + … + 30) ≈ 232,500 input tokens in total, not 15,000. Capping the history window, summarising old turns, and putting stable parts (system prompt, tools) first so prompt caching hits all pull that number down.
::::

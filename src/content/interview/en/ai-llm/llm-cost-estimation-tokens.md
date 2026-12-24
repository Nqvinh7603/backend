---
title: "How do you estimate the cost of a feature that uses an LLM?"
level: mid
access: pro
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
  why: "Each tool round resends the whole context, and output tokens usually cost several times more than input, so cost is per completed task using real token counts from `usage`. Estimating from characters is wrong, especially for Vietnamese."
  wrong:
    - "Dividing by 4 is a rough English rule and Vietnamese uses more tokens; it also skips the system prompt, history and tools."
    - "It is usually the reverse: output tokens cost several times more than input, so skipping them misses a large part."
    - "Each tool round is one more model call that resends the whole context plus the tool result."
---

## Short answer

**Cost = input tokens × input price + output tokens × output price**, times tasks per day. Count per **completed task**, including retries and tool-call rounds.

```mermaid
flowchart TD
  A["Input tokens × input price"] --> S["Cost per call"]
  B["Output tokens × output price"] --> S
  S -->|"× tool rounds, retries"| T["Cost per task"]
  T -->|"× tasks per day"| D["Cost per day"]
```

**3 points to say:**

1. Measure real tokens from the `usage` field.
2. Every tool round resends the whole context.
3. Output tokens usually cost several times input tokens.

## 1. A sample calculation?

Like a taxi fare: count the detours and waiting time, not just the straight-line distance.

- One task has 3 tool rounds, each ~4,000 input tokens, ~800 output tokens for the whole task.
- Input: 3 × 4,000 = 12,000; output: 800.
- Multiply by each price, then by tasks per day.

## 2. What goes into input tokens?

The system prompt, conversation history, tool descriptions, tool results, RAG documents: all resent every round.

## 3. In what order do you cut costs?

- Prompt caching (the fixed prefix).
- Batch work that doesn't need an instant answer.
- Fewer input/output tokens: trim context, cap answer length.
- Only then a smaller model, with quality measured.

## Follow-up questions

- **Why not estimate from character counts?** Vietnamese takes more tokens than English, and tokenizers differ.
- **Are retries billed?** Yes, every attempt pays for its tokens again.
- **Trap:** "Estimating from a single call is enough." Tool-using tasks call many rounds, each resending the whole context.

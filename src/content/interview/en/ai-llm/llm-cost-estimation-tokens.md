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

Take input tokens × input price, add output tokens × output price, then multiply by tasks per day. Count per finished task, including every tool round and every retry.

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
3. Output tokens cost several times more than input.

## 1. Working out one task with three tool rounds

A customer asks "where is my order", and answering takes three rounds with the model. Each round sends about 4,000 input tokens, and the three together produce about 800 output tokens.

- Input: 3 × 4,000 = 12,000 tokens.
- Output: 800. If the output price is 5 times the input price, that costs as much as 4,000 input tokens.
- The whole task equals 16,000 input tokens. Multiply by the price, then by tasks per day.

Count a single call and the input shrinks to 4,000, which misses two thirds of it.

## 2. A short question, 4,000 input tokens

The model remembers nothing between calls. Every round has to resend the system prompt, chat history, tool descriptions, tool results and RAG documents. The customer's sentence is a small piece of that.

So don't count the words in the question. Run a few dozen real tasks and read `usage`.

## 3. Where to cut when the number is too high

Start with the changes that don't make answers worse:

1. Cache the fixed start of the prompt.
2. Batch the work that can wait.
3. Trim the context and cap the answer length.
4. Move to a smaller model, once you can measure quality.

## Follow-up questions

- **Can you divide the character count by 4?** That is a rough rule for English. Vietnamese takes more tokens, and every tokenizer counts differently.
- **Are retries billed?** Any attempt the model ran can be billed, even if your side timed out first.
- **Trap:** Ignoring output tokens because there are few of them. In the example above, those 800 tokens are a quarter of the cost.

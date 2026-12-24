---
title: "The LLM bill went from 1,200 USD to 9,800 USD in a month and nobody can name the endpoint. How do you investigate and prevent it next time?"
level: senior
access: pro
order: 330
subtopic: cost-observability
tags: [llm, cost, observability, incident]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-prompt-content-logging-pii, prompt-regression-ci-gate-and-model-alias]
quiz:
  question: "The LLM bill grew 8× in a month and total tokens per endpoint do not reveal the culprit. Next investigation step?"
  options:
    - "Switch every feature to the cheapest model right away to cut cost"
    - "Split tokens by feature, model, prompt version; check the per-request spread"
    - "Open a ticket with the provider, since they must be billing incorrectly"
    - "Turn off prompt caching, since caching increases billed tokens"
  answer: 1
  why: "Totals hide where things bloat; the per-request input token distribution by feature and prompt version exposes full history stuffing, RAG fetching too many chunks, or agents looping on tools. Blindly switching models does not fix the cause."
  wrong:
    - "The price per token drops, but the bloat is still there and nobody knows where; quality may fall too."
    - "The bill is computed from the tokens you sent. Until you check your own `usage`, there is no basis to blame the provider."
    - "Cached reads are billed cheaper than normal input tokens, so turning caching off only raises the bill."
---

## Short answer

Split tokens by **feature, model, prompt version**, then look at **the distribution of input tokens per request**, not just totals. Usual culprits: **bloated context** and **agents looping on tools**.

```mermaid
flowchart TD
  A["Tokens by feature × model"] --> B["p50/p95 input tokens<br/>per request"]
  B --> C["Tool rounds<br/>per request"]
  C --> D["Compare by prompt_version"]
  D --> E["Cache-read ratio"]
```

**3 points to say:**

1. Totals hide where it bloats.
2. Measure input and output tokens separately.
3. Alert against a daily budget.

## 1. In what order do you investigate?

Like an electricity bill up 8×: the total tells you nothing, you look at which device and which hours rose.

- Split by `feature` and `prompt_version`: which deploy did it start with?
- Look at the input tokens per request distribution (p50, p95), not just the average.
- Open a few requests at p95 and above to see what's inside.

## 2. Common culprits?

| Cause | Sign |
|---|---|
| Whole conversation history stuffed in | input tokens grow with session length |
| RAG fetching too many chunks | input tokens jump after a top-k change |
| Agent looping on tools | tool rounds per request rise, tokens grow almost quadratically |

## 3. How do you prevent it next time?

- Alert when daily cost exceeds the budget.
- Ship prompt changes via configuration for quick rollback.
- Cap tool rounds and the history length you send.

## Follow-up questions

- **Where do you measure to catch everything?** Wrap the whole tool loop so every round is counted.
- **Does switching to a cheaper model fix it?** It only lowers the unit price; the context still bloats.
- **Trap:** "Total tokens per endpoint will reveal the culprit." Totals hide bloated requests; look at the distribution.

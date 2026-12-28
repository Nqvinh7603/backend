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
  question: "The LLM bill grew 8× in a month and total tokens per endpoint do not show what is driving it. Next investigation step?"
  options:
    - "Switch every feature to the cheapest model right away to cut cost"
    - "Split tokens by feature, model, prompt version; check the per-request spread"
    - "Open a ticket with the provider, since they must be billing incorrectly"
    - "Turn off prompt caching, since caching increases billed tokens"
  answer: 1
  why: "Totals do not show which part grew. The per-request input token distribution by feature and prompt version does: requests that send the whole chat history, RAG fetching too many chunks, or agents calling tools in a loop. Switching models does not fix the cause."
  wrong:
    - "The price per token drops, but the extra tokens are still there and nobody knows where they come from; quality may fall too."
    - "The bill is computed from the tokens you sent. Until you check your own `usage`, there is no basis to blame the provider."
    - "Cached reads are billed cheaper than normal input tokens, so turning caching off only raises the bill."
---

## Short answer

Split tokens by feature, model and prompt version, then look at how input tokens are spread across requests. The usual finding is a bloated context, or an agent going round and round on tools.

```mermaid
flowchart TD
  A["Tokens by feature × model"] --> B["p50/p95 input tokens<br/>per request"]
  B --> C["Tool rounds<br/>per request"]
  C --> D["Compare by prompt_version"]
  D --> E["Cache-read ratio"]
```

**3 points to say:**

1. The total hides where it bloats.
2. Measure input and output tokens separately.
3. Alert against a daily budget.

## 1. Look at p50 and p95, not the average

Take a feature with 1,000 requests. 900 of them use 2,000 input tokens and 100 use 60,000. The average is 7,800, a bit high but nothing odd. Put p50 at 2,000 next to p95 at 60,000 and it shows: a tenth of the requests eat 77% of the tokens.

So first split by `feature` and `prompt_version`, and see which line starts climbing and from which deploy. Then check p50 and p95 for that group, and open a few requests at p95 or above to read them.

## 2. Three causes of rising input tokens

| Cause | Sign |
|---|---|
| Whole chat history sent each time | input tokens grow with session length |
| RAG fetching too many chunks | input tokens jump after a top-k change |
| Agent looping on tools | tool rounds per request go up |

A looping agent costs more than people expect, because each round resends the earlier ones. If every round adds 2,000 tokens, 5 rounds send 30,000 in total and 10 rounds send 110,000.

## 3. Budget alerts and tool-round limits

Alert when the daily cost passes the budget, so you don't learn it from the monthly bill. Cap the tool rounds and the length of history you send. Make prompts switchable through configuration, so rolling back needs no deploy.

## Follow-up questions

- **Where do you put the measurement?** Around the whole tool loop, so no call is missed.
- **Could the cache be the cause?** Yes. If the cache-read ratio falls after a deploy, the same tokens cost more.
- **Trap:** Moving everything to a cheap model before finding the cause. The unit price drops, the context stays bloated, and now quality is a worry too.

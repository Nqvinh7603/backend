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
---

## Short answer

Break tokens down by **feature, model and prompt version**, then look at **the distribution of input tokens per request**, not just the total. The usual culprits are **bloated context** and **agents looping on tools**.

```mermaid
flowchart TD
  A["Tokens by feature × model"] --> B["p50/p95 input tokens<br/>per request"]
  B --> C["Tool rounds<br/>per request"]
  C --> D["Compare by prompt_version"]
  D --> E["Cache-read ratio"]
```

**3 points to say:**

1. Usual causes: **history stuffed in whole**, **RAG fetching too many chunks**, **agents looping on tools** (tokens grow roughly quadratically with turns).
2. Measure **input and output tokens separately** with an advisor **wrapping outside** the tool loop, labelled `feature` and `prompt_version`.
3. Prevent the next one: **daily budget alerts**, prompts **rolled back via config**, limits on tool rounds and history length.

## 1. In what order do you investigate?

1. **Input/output tokens by feature × model**, converted to money: the growing feature shows up immediately.
2. **p50/p95 input tokens per request** for that feature: more requests, or bigger requests?
3. **Chat turns per request**: an agent looping on tools makes tokens grow **almost quadratically** with turns.
4. **Compare by `prompt_version`**: does the jump coincide with a prompt change?
5. **Cache-read share of input tokens**: is prompt caching still hitting after the prompt prefix changed?

## 2. How do you measure it?

Spring AI already has `gen_ai.client.token.usage`; add a `CallAdvisor` wrapping **outside** the advisor chain to attach `feature` and `prompt_version`:

```java
meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
```

- Measure **input and output separately** because prices differ; `getTotalTokens()` can't be used for cost.
- Place the advisor **outside the tool loop** so usage is the accumulated total.

## 3. How do you prevent a repeat?

- An alert like **"feature X above 150% of its 7-day average"** catches it faster than the month-end bill.
- Prompts **switchable via config** so you can revert within minutes.
- **Cap tool rounds** and **history length** sent.

## Follow-up questions

- **Where does per-user cost go?** Not into metric labels (cardinality); into a daily aggregate table or derive it from traces.
- **Where do you compute money?** Store tokens, multiply by the price table on the dashboard; prices hard-coded in code go wrong silently.
- **Trap:** "Total tokens rose, so traffic rose." Usually each request got bigger, like a 30-turn session sending 40,000 tokens because the whole history rides along every turn.

::::deep[Why tool loops grow tokens almost quadratically]
Each tool round is another model call, and each call resends the whole conversation plus earlier tool results. If each round adds k tokens, n rounds cost about k × n(n+1)/2 input tokens. An agent stuck looping 20 rounds instead of 3 can cost ~35× more. Cap the rounds, detect repeated calls to the same tool with the same arguments, and truncate long tool results before feeding them back.
::::

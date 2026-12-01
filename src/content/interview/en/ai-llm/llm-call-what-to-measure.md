---
title: "What should you measure for an LLM call in production?"
level: mid
access: free
order: 310
subtopic: cost-observability
tags: [observability, opentelemetry, llm, token-usage]
posts: [observability-cho-llm-call]
related: [llm-cost-spike-investigation, llm-prompt-content-logging-pii, how-to-test-llm-output]
quiz:
  question: "The log only says `POST /reply 200 4.2s`. To find which request burned 40,000 tokens, what should each LLM call record?"
  options:
    - "The full prompt and response, written straight into the shared application log"
    - "Only the request's total duration, since tokens are proportional to time"
    - "`user_id` as a metric label to split cost per person"
    - "Tokens in/out/cached, model returned, `finish_reason`, feature, prompt"
  answer: 3
  why: "One user request can be several calls, so each call must be measured by tokens, model and business labels. Metric labels must be low-cardinality (no `user_id`), and prompt content does not go into the shared log."
---

## Short answer

Each call needs: **requested model and the model actually returned**, **input, output and cache-read tokens**, **duration**, **`finish_reason`**, plus two business labels: **feature** and **prompt version**.

```mermaid
flowchart TD
  A["Each LLM call"] --> M["Metric: tokens, model,<br/>feature, prompt_version"]
  A --> T["Trace: one span per call"]
  A -->|"only when needed"| N["Content: sampled,<br/>PII filtered"]
```

**3 points to say:**

1. A log line `POST /reply 200 4.2s` can't tell which request burned **40,000 tokens**; one user request is **many calls**, each turn resending the whole context.
2. Use the **OpenTelemetry GenAI conventions** (`gen_ai.usage.input_tokens`…), still at **Development** stability, so names may change; Spring AI emits them via Micrometer.
3. Metrics get only **low-cardinality labels**, no `user_id`; content only when needed, **PII filtered**.

## 1. Why aren't ordinary logs enough?

- Cost and quality vary **per request**, not per endpoint.
- One user request can become **many calls**: retrieval, several chat turns, tool calls; each turn **resends the whole context**.
- A line like `POST /reply 200 4.2s` can't tell you which request burned **40,000 tokens**.

## 2. The OpenTelemetry GenAI attributes?

| Level | Examples |
|---|---|
| Required | `gen_ai.operation.name` (`chat`, `embeddings`, `execute_tool`…), `gen_ai.provider.name` |
| Recommended | `gen_ai.response.model`, `gen_ai.response.finish_reasons`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens` |
| Opt-in | `gen_ai.input.messages`, `gen_ai.output.messages` (sensitive data) |

Span name `{gen_ai.operation.name} {gen_ai.request.model}`, kind `CLIENT`.

## 3. How do you split metrics, traces and content?

- **Metrics**: **low-cardinality** labels (model, feature, `prompt_version`, token type). **Never** `user_id` or `conversation_id` as labels.
- **Traces**: per-request detail, tokens per span.
- **Content**: only when needed, **PII scrubbed**, sampled, short retention.

Spring AI emits Micrometer observations out of the box: `gen_ai.client.operation`, `gen_ai.client.token.usage`, `spring.ai.tool`, `db.vector.client.operation`.

## Follow-up questions

- **Which names changed?** `gen_ai.system` → `gen_ai.provider.name`, `prompt_tokens` → `input_tokens`; dashboards must follow the names your library actually emits.
- **Store money or tokens?** Store tokens and compute cost on the dashboard from a price table; price changes need no code change.
- **Trap:** "The returned model is always the requested model." With aliases it can differ; group quality by **the returned model**.

::::deep[Why user_id isn't a metric label]
Each distinct label value creates its own **time series**. `user_id` across a million users, multiplied by model × feature × token type, means tens of millions of series: Prometheus eats RAM, queries slow down, the backend bill explodes. Per-user detail belongs in **traces** and logs (with a traceId), where each request is one record rather than a series that lives forever.
::::

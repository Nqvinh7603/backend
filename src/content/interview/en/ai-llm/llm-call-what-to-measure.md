---
title: "What should you measure for an LLM call in production?"
level: mid
access: pro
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
  wrong:
    - "Prompts hold customer data, so they do not go into the shared log; token counts come from `usage`, not the content."
    - "Duration mostly follows output tokens. A call with 40,000 input tokens can still return fast if the reply is short."
    - "`user_id` has too many values; as a label it explodes the number of time series. Keep it in traces or logs."
---

## Short answer

Each LLM call should record: **the model**, **input, output and cached tokens**, **duration**, **`finish_reason`**, plus two business labels: **feature** and **prompt version**.

```mermaid
flowchart TD
  A["Each LLM call"] --> M["Metric: tokens, model,<br/>feature, prompt_version"]
  A --> T["Trace: one span per call"]
  A -->|"only when needed"| N["Content: sampled,<br/>PII filtered"]
```

**3 points to say:**

1. One user request means several calls.
2. Use the OpenTelemetry GenAI conventions.
3. Low-cardinality metric labels, no `user_id`.

## 1. Why aren't normal logs enough?

Like a bill that only says "total 4 million" with no items: you can't tell what was expensive. `POST /reply 200 4.2s` doesn't say which request cost 40,000 tokens, because one request may call the model many rounds, each resending the whole context.

## 2. Which standard to follow?

The OpenTelemetry GenAI conventions: `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`… Spring AI emits them through Micrometer. The standard is still evolving, so names may change.

## 3. How do you split metrics, traces and content?

| Where | What |
|---|---|
| Metrics | tokens and duration by model, feature, prompt version |
| Traces | each call within a request |
| Prompt content | only when needed, PII filtered, stored separately |

## Follow-up questions

- **Why no `user_id` on metrics?** Too many values bloat the metrics system; keep `user_id` in traces.
- **Can the returned model differ from the requested one?** Yes, with aliases; record both.
- **Trap:** "Log every prompt to the shared log for easy debugging." It leaks personal data and bloats the logs.

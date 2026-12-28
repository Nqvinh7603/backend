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

For each call, record the model, the input, output and cached tokens, the duration and `finish_reason`. Add two labels of your own, feature and prompt version, so you can tell where the money goes.

```mermaid
flowchart TD
  A["Each LLM call"] --> M["Metric: tokens, model,<br/>feature, prompt_version"]
  A --> T["Trace: one span per call"]
  A -->|"only when needed"| N["Content: sampled,<br/>PII filtered"]
```

**3 points to say:**

1. One user request can be several calls.
2. Name things after OpenTelemetry GenAI.
3. Low-cardinality metric labels, no `user_id`.

## 1. Why you measure each LLM call separately

The log line `POST /reply 200 4.2s` says all is well. It doesn't say how many model calls sat behind it. Suppose there were four tool rounds, each resending about 10,000 tokens of context: the request used 40,000 input tokens. The reply was short, so it still finished in 4.2 seconds.

So record every call separately. Take the token counts from the `usage` the provider returns instead of counting them yourself.

## 2. Name fields after OpenTelemetry GenAI conventions

The GenAI conventions already name most of this: `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`. Spring AI emits them through Micrometer. The conventions are still changing, so check the names your library version really emits before you build a dashboard.

Feature and prompt version are unknown to the library. You have to attach those.

## 3. What goes in metrics, traces and separate storage

Metrics hold tokens and duration, split by model, feature and prompt version. To find the request behind it, open the traces, where each call is a span and `user_id` belongs too.

Prompt content lives apart from both. Collect it only when needed, and filter out personal data first.

## Follow-up questions

- **Why no `user_id` on metrics?** Each label value creates more time series. 100,000 users means at least 100,000 series for one metric.
- **Can the returned model differ from the one you asked for?** Yes, when you call an alias. Record both.
- **Trap:** Copying whole prompts into the shared log to make debugging easy. Customers' names and phone numbers are in there, visible to anyone who can read the log.

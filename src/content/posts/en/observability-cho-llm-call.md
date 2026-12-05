---
title: "Observability for LLM calls: traces, tokens, cost and quality"
description: "Which request burned 40,000 tokens, which prompt version made answers worse: measuring an LLM call as an expensive, erratic dependency, following the OpenTelemetry GenAI semantic conventions, tagging feature and prompt version, without leaking user content."
date: 2026-11-27
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [observability, opentelemetry, llm, token-usage, micrometer, spring-ai, cost]
coverIcon: "opentelemetry"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · **7. Observability for LLM calls** · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  H["HTTP span"] --> R["retrieval span"]
  H --> C["chat span<br/>model, tokens in/out"]
  C --> T["execute_tool span"]
  C --> M["metrics: tokens, duration<br/>by feature + prompt"]
```

- An LLM call is a dependency billed by token: same endpoint, one request uses 800 tokens, another 40,000.
- Every call needs: model, input/output tokens, duration, `finish_reason`, feature, prompt version.
- Metrics carry only low-cardinality labels (model, feature, prompt); conversation and user ids go in traces.
- Prompt and answer content is **not** recorded by default; if enabled, redact PII and sample.
- Store tokens and compute cost on the dashboard from a price table; price changes need no code change.

**Read on if:** this month's LLM bill jumped and nobody can name the endpoint.
:::

::::sheet
### What to measure per LLM call
| Field | Example |
| --- | --- |
| requested / returned model | `gpt-4.1-mini` / `gpt-4.1-mini-2025-04-14` |
| input, output, cache-read tokens | 3,200 / 450 / 2,800 |
| duration, time to first token | 4.2 s / 0.6 s |
| `finish_reason` | `stop`, `length`, `tool_calls` |
| feature, prompt version | `support-reply`, `v7` |

### OpenTelemetry GenAI
Span name `{gen_ai.operation.name} {gen_ai.request.model}`, kind `CLIENT`. Attributes: `gen_ai.provider.name`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`. Status: **Development**, names still change.

### Content
`gen_ai.input.messages` and `gen_ai.output.messages` are opt-in. Spring AI: `log-prompt` and `log-completion` default to `false`.

### Remember
- Low-cardinality metric labels; IDs on traces.
- Store tokens, compute cost from a price table.
- Watch the `finish_reason = length` rate.
### Interview points
- Which request costs most? → Traces with tokens per span, grouped by feature.
- Is the new prompt worse? → Compare quality metrics by `prompt_version`.
- Can you log prompts? → Not by default; redact PII, sample, short retention.
### Common mistakes
- Putting `user_id` in a metric label.
- Logging full prompts in production.
- Measuring duration but not tokens.
::::

## 1. The problem

The LLM bill goes from 1,200 USD to 9,800 USD in a month. Logs only show `POST /support/reply 200 4.2s`. Three days later the cause turns up: prompt `v7` stuffs the whole conversation history into every turn, and a 30-turn session sends 40,000 tokens.

## 2. Key idea

The cost and quality of an LLM call vary **per request**, not per endpoint. One request becomes many calls (retrieval, several chat turns, tool calls), and each turn resends the whole context. Treat it as an expensive, erratic external API, with two new dimensions: **tokens** and **prompt version**.

| Question | Signal needed | Where |
| --- | --- | --- |
| Which feature costs most? | tokens by model and feature | metrics |
| Why did this request use 40,000 tokens? | tokens per span, number of chat turns | traces |
| Is prompt `v7` worse than `v6`? | quality score per version | metrics + offline evaluation |

### 2.1 Which signal goes where?

Low-cardinality things you aggregate go into **metrics**; per-request detail goes into **traces**; content only when you truly need it.

| Signal | Use when | Don't use when |
| --- | --- | --- |
| Metrics labelled `model`, `feature`, `prompt_version`, `token_type` | cost dashboards, alerts | labels like `user_id`, `conversation_id`: time series explode |
| Spans following the **OpenTelemetry GenAI conventions** (`gen_ai.*`) | finding why one request was slow or expensive | you need the monthly total |
| Recording prompt/answer content | quality evaluation on PII-redacted samples | by default in production |

Cost: store **token counts** and multiply by a price table on the dashboard. Prices change a few times a year; cost computed in code goes silently wrong.

## 3. In Java

Spring AI already emits observations through Micrometer (duration, tokens, tools, vector store). You only add two business labels:

```java
class LlmUsageAdvisor implements CallAdvisor {
    private final MeterRegistry meters;
    LlmUsageAdvisor(MeterRegistry meters) { this.meters = meters; }
    public String getName() { return "llm-usage"; }
    public int getOrder() { return 0; }          // outermost: usage summed across the tool loop
    public ChatClientResponse adviseCall(ChatClientRequest req, CallAdvisorChain chain) {
        ChatClientResponse res = chain.nextCall(req);
        Usage u = res.chatResponse().getMetadata().getUsage();
        Tags tags = Tags.of(
            "feature", String.valueOf(req.context().getOrDefault("feature", "unknown")),
            "prompt_version", String.valueOf(req.context().getOrDefault("prompt_version", "unknown")),
            "model", res.chatResponse().getMetadata().getModel());
        meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
        meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
        return res;
    }
}
// Call with: .advisors(a -> a.param("feature", "support-reply").param("prompt_version", "v7"))
```

Other languages: Python and Node have OpenTelemetry instrumentation for the OpenAI and Anthropic SDKs; in Go you write `gen_ai.*` attributes on spans yourself.

::::deep[Conventions, content and the dashboards to have]
- **The GenAI conventions** are still in Development; names have changed a few times (`gen_ai.system` became `gen_ai.provider.name`). Check the real names at `/actuator/prometheus` before building dashboards.
- **The returned model** (`gen_ai.response.model`) can differ from the requested one: a `-latest` alias may point to a new release. Group quality by the returned model.
- **Content**: Spring AI turns off `log-prompt`, `log-completion` and tool `include-content` by default. When you need it: a separate store (an `llm_sample` table), PII redaction, 1–5% sampling, 14–30 days retention, and keep `response.id` and `prompt_version` to join with traces.
- **Dashboards**: input/output tokens by feature × model converted to money; p95 input tokens per request (context bloat); the `finish_reason = length` rate (cut off by `max_tokens`); chat turns per request (agents looping on tools); 429/5xx rates by provider; quality score by `prompt_version`.
- **Daily-budget alerts** ("feature X above 150% of its 7-day average") catch bugs faster than the month-end invoice.
::::

## 4. Working with AI

**Delegate to AI:** a token-measuring advisor, PromQL and dashboards, a PII filter for content samples.

**Check yourself:**

- [ ] No `user_id`, `conversation_id`, question text or full URLs in metric labels.
- [ ] Prompt and answer content is off by default; where it's on, there's PII redaction, sampling and retention.
- [ ] Every call carries `feature` and `prompt_version`; usage covers every tool turn.
- [ ] Cost comes from tokens and a price table, not hard-coded in the service.

## 5. Exercises

### Exercise 1: Review an advisor that "tracks cost per user"

After a week, Prometheus uses 14 GB of RAM. Find the bugs and fix them.

```java
meters.counter("llm.tokens",
    "user", req.context().get("userId").toString(),
    "question", userText.substring(0, Math.min(80, userText.length())),
    "model", model).increment(u.getTotalTokens());
```

::::deep[Solution to Exercise 1]
- `user` and `question` are unbounded labels: 50,000 users × millions of distinct questions means millions of time series.
- Customer questions end up in the metrics system, with no PII redaction and no retention limit.
- `getTotalTokens()` is wrong for cost because input and output are priced differently. `get("userId").toString()` throws NPE when it's missing.
- Fix: labels are only `feature`, `prompt_version`, `model`, `type`. Per-user cost is summed into an `llm_usage(user_id, day, input_tokens, output_tokens)` table, or taken from traces.
::::

### Exercise 2: Read the dashboard after a deploy

Thursday afternoon: p95 output tokens go from 420 to 1,024, the `finish_reason = length` rate from 0.5% to 38%, p95 duration from 4 s to 11 s. `prompt_version` changed from `v12` to `v13`. Diagnose, act within 15 minutes, fix the root cause.

::::deep[Solution to Exercise 2]
- Output tokens hit exactly 1,024 and 38% of answers are cut: they're capped by `max_tokens = 1024`. Prompt `v13` makes the model write much more (perhaps it dropped "answer in at most 5 sentences"). Generation time scales with output tokens.
- **15 minutes:** flip the `prompt_version` flag back to `v12` (prompts switch via config, no deploy).
- **Root fix:** diff the two prompts, rerun the golden test set with checks on length and the `length` rate; alert when the `length` rate passes 5%.
::::

## Summary

- Measure every LLM call: model, input/output tokens, duration, `finish_reason`, feature, prompt.
- Metrics carry only low-cardinality labels; user and conversation ids go in traces.
- Content is off by default; when on, a separate store, PII redaction, sampling.
- Store tokens, compute cost from a price table on the dashboard.
- Alert on daily budgets, don't wait for the invoice.

Further reading: [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

## Useful phrases for interviews

- "We track token usage per feature and per prompt version."
- "User ID is a high-cardinality label, so it goes on the trace, not the metric."
- "We follow the OpenTelemetry GenAI semantic conventions."
- "Content capture is off by default and sampled when enabled."
- "PII redaction runs before anything is stored."
- "A spike in the `length` finish reason means answers are being truncated."
- "Every metric is tagged with the prompt version so we can compare releases."

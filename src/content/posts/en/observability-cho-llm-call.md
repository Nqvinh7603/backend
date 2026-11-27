---
title: "Observability for LLM calls: traces, tokens, cost and quality"
description: "Which request burned 40,000 tokens, which prompt version made answers worse: measuring an LLM call as an expensive, erratic dependency, following the OpenTelemetry GenAI semantic conventions, tagging feature and prompt version, without leaking user content."
date: 2026-11-27
area: devops-tooling
level: senior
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

- An LLM call is a dependency billed per token: same endpoint, one request 800 tokens, the next 40,000.
- Every call needs: model, tokens in/out, duration, `finish_reason`, feature, prompt version.
- Metrics carry only low-cardinality labels (model, feature, prompt); conversation and user IDs go on traces.
- Prompt and answer content is **not** recorded by default; when enabled, redact PII and sample.
- Store tokens and compute cost in the dashboard from a price table; price changes need no code change.

**Read on if:** this month's LLM bill went up and nobody can name the endpoint, or you just changed a prompt and don't know whether answers got better or worse.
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

## 1. The real problem

The LLM bill went from 1,200 USD to 9,800 USD in a month. The logs only show `POST /support/reply 200 4.2s`. It took three days to find out: prompt `v7` packed the whole conversation history into every turn, so a 30-turn session sent 40,000 tokens.

## 2. Why logs usually aren't enough

**Key idea:** the cost and quality of an LLM call vary **per request**, not per endpoint. Measure each call and tag it with whatever makes it vary.

```mermaid
sequenceDiagram
  participant U as Client
  participant S as Service
  participant V as pgvector
  participant L as LLM API
  U->>S: POST /support/reply
  S->>V: retrieval (5 chunks, 2,400 tokens)
  S->>L: chat (in 3,200, out 450)
  L-->>S: tool_calls: getOrder
  S->>S: execute_tool getOrder
  S->>L: chat (in 3,900, out 380)
  L-->>S: stop
  S-->>U: 200, 4.2 s
```

One user request becomes several calls: retrieval, one or more chat turns, tool calls. Each turn resends the whole context, so tokens grow with the number of turns. It's the problem of any usage-billed dependency, in Go or Node just the same:

| Question | Signal needed | Where |
| --- | --- | --- |
| Which feature costs most? | tokens by model, feature | metrics |
| Why did this request use 40,000 tokens? | tokens per span, number of chat turns | trace |
| Is prompt `v7` worse than `v6`? | quality score by version | metrics + offline evaluation |
| What did the model tell this customer? | content, PII-redacted | sampled store, short retention |

## 3. Mental model

**Key idea:** treat an LLM call like an expensive, erratic external API; apply the familiar three pillars and add two new dimensions, **tokens** and **prompt version**.

Splitting rule: low-cardinality things you aggregate go to metrics; per-request detail goes to traces; content only when truly needed.

| Signal | Use when | Don't use when |
| --- | --- | --- |
| Metrics labelled `model`, `feature`, `prompt_version`, `token_type` | cost dashboards, alerts, comparing versions | the label is `user_id` or `conversation_id` (series explosion) |
| Spans following the GenAI conventions | chasing one slow or expensive request | you need monthly total cost |
| Recording prompt/answer content | consented debugging, quality evaluation on samples | by default in production, unredacted data |
| User feedback (thumbs) tied to `response.id` | measuring real quality | as a full replacement for offline evaluation |

Cost: store token counts and multiply by a price table in the dashboard. Model prices change a few times a year; cost computed in code goes silently wrong.

## 4. In Java

**Key idea:** Spring AI emits observations through Micrometer out of the box; you add just two business labels, feature and prompt version.

```java
class LlmUsageAdvisor implements CallAdvisor {
    private final MeterRegistry meters;
    LlmUsageAdvisor(MeterRegistry meters) { this.meters = meters; }

    public String getName() { return "llm-usage"; }
    public int getOrder() { return 0; }          // outer: usage is cumulative over the tool loop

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

// Call: .advisors(a -> a.param("feature", "support-reply").param("prompt_version", "v7"))
```

Other languages: Python and Node have OpenTelemetry instrumentation libraries for the OpenAI and Anthropic SDKs; in Go you set the `gen_ai.*` attributes on the span yourself. Checked against the Spring AI 2.1 docs and the semantic-conventions-genai repository.

::::deep[What Spring AI emits, and the OpenTelemetry GenAI attributes]
Spring AI records observations through Micrometer, following the OpenTelemetry GenAI semantic conventions:

| Observation / metric | Prometheus | Notes |
| --- | --- | --- |
| `spring.ai.chat.client` | `gen_ai_chat_client_operation_seconds_*` | every `ChatClient` call |
| `gen_ai.client.operation` | `gen_ai_client_operation_seconds_*` | every model call (chat, embedding) |
| `gen_ai.client.token.usage` | `gen_ai_client_token_usage_total{gen_ai_token_type=input\|output\|total}` | tokens |
| `db.vector.client.operation` | `db_vector_client_operation_seconds_*` | vector store `query`, `add`, `delete` |
| `spring.ai.tool` | | every tool run, `gen_ai.operation.name=execute_tool` |

Inference span attributes in the latest Development version (repository `open-telemetry/semantic-conventions-genai`):

| Level | Attributes |
| --- | --- |
| Required | `gen_ai.operation.name` (`chat`, `embeddings`, `execute_tool`, `invoke_agent`, `retrieval`…), `gen_ai.provider.name` |
| Conditionally required | `gen_ai.request.model`, `error.type`, `gen_ai.conversation.id` (when readily available) |
| Recommended | `gen_ai.response.model`, `gen_ai.response.id`, `gen_ai.response.finish_reasons`, `gen_ai.request.temperature`, `gen_ai.request.max_tokens`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens`, `gen_ai.usage.cache_write.input_tokens` |
| Opt-in (sensitive data) | `gen_ai.input.messages`, `gen_ai.output.messages`, `gen_ai.system_instructions`, `gen_ai.tool.definitions` |

- The conventions are still **Development**. Names have changed several times: `gen_ai.system` became `gen_ai.provider.name`, `gen_ai.usage.prompt_tokens` became `gen_ai.usage.input_tokens`; token metrics in the newest version are split into `gen_ai.client.inference.usage.*`. Spring AI 2.1 observations still use the `gen_ai.system` key. Dashboards should query the names your library actually emits, and pin versions.
- The `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` environment variable of OTel instrumentations takes `NO_CONTENT` (default), `SPAN_ONLY`, `EVENT_ONLY`, `SPAN_AND_EVENT`.
- The returned model (`gen_ai.response.model`) may differ from the requested one: a `-latest` alias moves to a new version without you changing anything. Group quality by the returned model.
::::

::::deep[Prompt content: when and how to record it]
Spring AI turns off everything with content by default, and the docs warn about data exposure when you enable it:

```yaml
spring:
  ai:
    chat:
      observations:
        log-prompt: false
        log-completion: false
    chat.client:
      observations:
        log-prompt: false
        log-completion: false
    vectorstore:
      observations:
        log-query-response: false
    tools:
      observations:
        include-content: false   # tool arguments and results
```

When you need content to evaluate quality:

- Write to a dedicated store (an `llm_sample` table), not the shared logs the whole team reads.
- Redact PII before writing (phone numbers, emails, card numbers), sample 1–5%, keep 14–30 days.
- Store `gen_ai.response.id` and `prompt_version` to join samples with traces and user feedback.
- Keep prompt templates versioned in Git; samples only need the filled-in variables, not the whole prompt.
::::

::::deep[Dashboards and alerts worth having]
| Chart / alert | Why |
| --- | --- |
| Input/output tokens by feature × model, converted to money | spot the feature burning money |
| p50/p95 input tokens per request | context bloat (history, RAG fetching too much) |
| `finish_reason = length` rate | answers cut off by `max_tokens` |
| Cache-read share of input tokens | whether prompt caching still works |
| Chat turns per request | an agent looping on tools |
| 429/5xx rate by provider | quota, need for fallback |
| Time to first token (streaming) | user experience |
| "No information" rate, evaluation score by `prompt_version` | quality after every prompt change |

A daily budget alert ("feature X above 150% of its 7-day average") catches mistakes faster than the end-of-month bill. Link traces and logs through `traceId` as in [Distributed tracing](/en/posts/distributed-tracing-opentelemetry).
::::

## 5. Working with AI

**Key idea:** AI writes instrumentation and dashboards quickly; you must own three things yourself: label cardinality, sensitive data, and attribute names matching what the library really emits.

**Hand to the AI:** an advisor or interceptor measuring tokens, PromQL queries and dashboards, a PII redactor for content samples.

**Check yourself in AI-written code:**

- [ ] No `user_id`, `conversation_id`, question text or full URL in metric labels.
- [ ] Prompt and answer content off by default; where enabled, PII redaction, sampling and retention.
- [ ] Every call has `feature` and `prompt_version`.
- [ ] Usage is measured outside the tool loop, or every turn is added up.
- [ ] Metric names in the dashboard match what the library emits (check `/actuator/prometheus`).
- [ ] Cost is computed from tokens and a price table, not hard-coded in the service.
- [ ] A null label can't make `Tags.of` throw.

**Sample prompt:**

```text
A Spring Boot service calls an LLM through Spring AI ChatClient, with RAG and tools.
1. List every metric and span Spring AI emits (real Prometheus names).
2. Propose labels for the token metric; for each, estimate the maximum number of values.
3. Write PromQL: cost per feature per day, from the price table below.
4. Point out every place user content could be written to logs or traces.
Don't enable content capture.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the metric label bug, choose where content lives, read a cost dashboard.

### Exercise 1: Review an advisor the AI wrote

The AI wrote the advisor below, described as "detailed cost per user". A week later Prometheus uses 14 GB of RAM. Find the bug and fix it.

```java
meters.counter("llm.tokens",
    "user", req.context().get("userId").toString(),
    "question", userText.substring(0, Math.min(80, userText.length())),
    "model", model).increment(u.getTotalTokens());
```

::::deep[Solution to Exercise 1]
`user` and `question` are labels with unbounded values: 50,000 users × millions of distinct questions create millions of time series. One more bug: user questions now sit in the metrics system, which has no PII redaction or retention policy.

Fix: labels are only `feature`, `prompt_version`, `model`, `type`. Per-user cost goes to an aggregated `llm_usage(user_id, day, input_tokens, output_tokens)` table, or comes from traces. `getTotalTokens()` is also wrong for cost because input and output tokens are priced differently; measure them separately.
::::

### Exercise 2: Choose where to keep content for evaluation

The team wants to score answer quality weekly. The AI proposes (A) enabling `log-prompt` and `log-completion` and shipping everything to ELK; or (B) an advisor writing a 2% PII-redacted sample to an `llm_sample` table, kept 30 days. Choose, and say what would change your mind.

::::deep[Solution to Exercise 2]
Choose **B**. A puts all customer content where the whole team and every dashboard can read it, with log retention (often 30–90 days) and no redaction. B is enough for evaluation: 2% of 100,000 calls/day is 2,000 samples, plenty for weekly scoring.

Change your mind when an audit requirement says every answer must be kept (still a dedicated store, encrypted, access-controlled), or traffic is too small to sample (take 100%, still redact).
::::

### Exercise 3: Read a dashboard

After Thursday afternoon's deploy: p95 input tokens per request went from 3,100 to 3,300, p95 output tokens from 420 to 1,024. The `finish_reason = length` rate went from 0.5% to 38%, p95 latency from 4 s to 11 s. `prompt_version` changed from `v12` to `v13`. Diagnose, what to do in 15 minutes, root fix.

::::deep[Solution to Exercise 3]
Output tokens hit exactly 1,024 and 38% of answers are cut off: answers are capped by `max_tokens = 1024`. Prompt `v13` makes the model write much longer (perhaps it dropped "answer in at most 5 sentences"). Latency rose because generation time scales with output tokens.

15 minutes: flip the `prompt_version` flag back to `v12` (prompts should switch through configuration, without a deploy). Root fix: diff the two prompts, rerun the golden test set ([Evaluating LLM output](/en/posts/danh-gia-output-llm)) with checks on length and the `length` rate, add an alert when that rate exceeds 2%.
::::

## Remember

- [ ] List the fields to measure for an LLM call and why.
- [ ] Split signals correctly into metrics, traces and a content sample store.
- [ ] Read the `gen_ai.*` attributes on a span and know the conventions are still Development.
- [ ] Add `feature` and `prompt_version` labels to Spring AI observations.
- [ ] Compute cost from tokens and a price table; alert on a daily budget.
- [ ] Review AI-written LLM instrumentation with the checklist in section 5: labels, PII, metric names.

## References

- [OpenTelemetry GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai) (the opentelemetry.io page now points to this repository)
- [Spring AI: Observability](https://docs.spring.io/spring-ai/reference/observability/index.html), [Spring AI: Usage](https://docs.spring.io/spring-ai/reference/api/usage-handling.html), [Spring AI: Advisors](https://docs.spring.io/spring-ai/reference/api/advisors.html)

Related: [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry), [Centralised logging and structured logs](/en/posts/logging-tap-trung-elk-va-structured-log), [Spring Boot Actuator and production monitoring](/en/posts/spring-boot-actuator-va-giam-sat-production).

## Useful phrases for interviews

- "We track token usage per feature and per prompt version."
- "User ID is a high-cardinality label, so it goes on the trace, not the metric."
- "We follow the OpenTelemetry GenAI semantic conventions."
- "Content capture is off by default and sampled when enabled."
- "PII redaction runs before anything is stored."
- "A spike in the `length` finish reason means answers are being truncated."
- "Every metric is tagged with the prompt version so we can compare releases."
